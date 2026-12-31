import { z } from "zod";

import { WITH_FILES, type BuildRecord } from "@/lib/first-win/record";
import { canClose, canReveal } from "@/lib/first-win/reveal";
import { canTransition, statusesBefore } from "@/lib/first-win/status";
import { prisma } from "@/lib/prisma";

export const ADMIN_ACTIONS = ["reveal", "close", "retry", "cancel", "delete_files"] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];
export const adminActionSchema = z.object({ action: z.enum(ADMIN_ACTIONS) });

/** The buttons that can do something for this request right now. */
export function availableActions(
  build: Pick<
    BuildRecord,
    "status" | "revealState" | "cancelRequested" | "bookingUid" | "filesDeletedAt"
  > & {
    files: readonly unknown[];
  },
): AdminAction[] {
  const actions: AdminAction[] = [];
  if (canReveal(build.status, build.revealState)) actions.push("reveal");
  if (canClose(build.status, build.revealState)) actions.push("close");
  if (build.status === "failed" && !build.filesDeletedAt && build.bookingUid) actions.push("retry");
  if (build.status === "booked" || (build.status === "building" && !build.cancelRequested)) {
    actions.push("cancel");
  }
  if (build.files.length > 0) actions.push("delete_files");
  return actions;
}

/**
 * Deletes the files now. A finished build holds the same information, so the runner is told to
 * remove its copy too, and the request ends. A build in progress is stopped first.
 */
export async function deleteFiles(build: BuildRecord, now = new Date()): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.firstWinFile.deleteMany({ where: { buildId: build.id } });
    await tx.firstWinBuild.update({ where: { id: build.id }, data: { filesDeletedAt: now } });
    await tx.firstWinBuild.updateMany({
      where: { id: build.id, status: "building" },
      data: { cancelRequested: true },
    });
    await tx.firstWinBuild.updateMany({
      where: {
        id: build.id,
        status: { in: ["ready", "revealed"] },
        runnerId: { not: null },
        revealState: { not: "closed" },
      },
      data: { revealState: "close_requested" },
    });
    await tx.firstWinBuild.updateMany({
      where: { id: build.id, status: { in: statusesBefore("expired") } },
      data: { status: "expired", version: { increment: 1 } },
    });
  });
}

/** Runs one button. False when the request has moved on and the button no longer applies. */
export async function runAdminAction(
  id: string,
  action: AdminAction,
  now = new Date(),
): Promise<"ok" | "not_found" | "refused"> {
  const build = await prisma.firstWinBuild.findUnique({ where: { id }, include: WITH_FILES });
  if (!build) return "not_found";
  if (!availableActions(build).includes(action)) return "refused";
  const where = { id, status: build.status, revealState: build.revealState };

  switch (action) {
    case "reveal": {
      const { count } = await prisma.firstWinBuild.updateMany({
        where,
        data: { revealState: "open_requested" },
      });
      return count > 0 ? "ok" : "refused";
    }
    case "close": {
      const { count } = await prisma.firstWinBuild.updateMany({
        where,
        data: { revealState: "close_requested" },
      });
      return count > 0 ? "ok" : "refused";
    }
    case "retry": {
      if (!canTransition(build.status, "booked")) return "refused";
      // The call is checked with Cal.com again when it's claimed.
      const { count } = await prisma.firstWinBuild.updateMany({
        where,
        data: {
          status: "booked",
          version: { increment: 1 },
          attempt: 0,
          error: null,
          summary: null,
          checks: [],
          completedAt: null,
          cancelRequested: false,
          leaseTokenHash: null,
          leaseExpiresAt: null,
        },
      });
      return count > 0 ? "ok" : "refused";
    }
    case "cancel": {
      const { count } = await prisma.firstWinBuild.updateMany({
        where,
        data:
          build.status === "building"
            ? { cancelRequested: true }
            : {
                status: "failed",
                error: "Cancelled.",
                completedAt: now,
                version: { increment: 1 },
              },
      });
      return count > 0 ? "ok" : "refused";
    }
    case "delete_files":
      await deleteFiles(build, now);
      return "ok";
  }
}

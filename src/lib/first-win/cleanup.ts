import { deleteFiles } from "@/lib/first-win/admin";
import { warnAboutCalls } from "@/lib/first-win/demos";
import { sweepExpiredLeases } from "@/lib/first-win/queue";
import { WITH_FILES } from "@/lib/first-win/record";
import { prisma } from "@/lib/prisma";

const DAY_MS = 86_400_000;
const IDLE_DAYS = 30;

/** The regular clean-up, safe to repeat: warnings for upcoming calls, expired files, abandoned requests, quiet builds and old counters. */
export async function cleanUp(
  now = new Date(),
): Promise<{ filesDeletedFor: number; expired: number }> {
  await sweepExpiredLeases(now);
  await warnAboutCalls(now);

  const due = await prisma.firstWinBuild.findMany({
    where: {
      OR: [
        { files: { some: { expiresAt: { lte: now } } } },
        // Built with sample data, so there are no files to run out.
        {
          files: { none: {} },
          status: { in: ["ready", "revealed"] },
          callAt: { lte: new Date(now.getTime() - IDLE_DAYS * DAY_MS) },
        },
      ],
    },
    include: WITH_FILES,
  });
  for (const build of due) await deleteFiles(build, now);

  const { count } = await prisma.firstWinBuild.updateMany({
    where: {
      status: {
        in: ["interviewing", "brief_ready", "confirmed", "files_ready", "not_a_fit", "failed"],
      },
      updatedAt: { lte: new Date(now.getTime() - IDLE_DAYS * DAY_MS) },
    },
    data: { status: "expired", version: { increment: 1 } },
  });
  await prisma.firstWinRateLimit.deleteMany({
    where: { windowStart: { lte: new Date(now.getTime() - 2 * DAY_MS) } },
  });
  return { filesDeletedFor: due.length, expired: count };
}

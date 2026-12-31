import { z } from "zod";

import { briefOf, contactOf, json } from "@/lib/first-win/record";
import { prisma } from "@/lib/prisma";

/**
 * Reusable parts from finished demos. The build machine removes any part holding that client's
 * data before sending it here. This checks again for names, then the part waits for approval:
 * only approved parts are given to later builds.
 */
const partFile = z.object({
  path: z.string().regex(/^(?!.*\.\.)[\w][\w./-]{0,59}$/),
  text: z.string().max(100_000),
});
const partSchema = z.object({
  name: z.string().trim().min(3).max(80),
  solves: z.string().trim().min(3).max(400),
  how: z.string().trim().min(3).max(1500),
  files: z.array(partFile).min(1).max(30),
});
export type Part = z.infer<typeof partSchema>;
export const learnedSchema = z.object({
  buildId: z.string().min(1).max(100),
  minutes: z.number().min(0).max(100_000),
  usd: z.number().min(0).max(10_000),
  parts: z.array(partSchema).max(12),
  /** Library parts this build used. */
  used: z.array(z.string().max(100)).max(40),
});

const LIBRARY_FOR_BUILDS = 25;
/** Vercel refuses more than 4.5 MB either way. */
export const MAX_LEARNED_BYTES = 4_000_000;
const MAX_LIBRARY_BYTES = 3_000_000;
const plain = (text: string) => text.toLowerCase().replace(/\s+/g, " ");

/** True when a part names the client, a person there, or their email. */
export function namesClient(part: Part, names: readonly string[]): boolean {
  const text = plain(JSON.stringify(part));
  return names
    .map((name) => plain(name.trim()))
    .filter((name) => name.length >= 4)
    .some((name) => text.includes(name));
}

/** Saves what a build cost and the parts it left behind. */
export async function saveLearned(input: z.infer<typeof learnedSchema>): Promise<boolean> {
  const build = await prisma.firstWinBuild.findUnique({ where: { id: input.buildId } });
  if (!build) return false;
  const contact = contactOf(build);
  const names = [
    contact?.company ?? "",
    contact?.name ?? "",
    contact?.email ?? "",
    contact?.email.split("@")[1] ?? "",
    briefOf(build)?.company ?? "",
  ];
  for (const part of input.parts) {
    if (namesClient(part, names)) continue;
    const { name, files, ...rest } = part;
    const data = { ...rest, files: json(files) };
    await prisma.firstWinPart.upsert({
      where: { buildId_name: { buildId: build.id, name } },
      create: { ...data, name, buildId: build.id },
      update: {},
    });
  }
  await prisma.firstWinPart.updateMany({
    where: { id: { in: input.used } },
    data: { uses: { increment: 1 } },
  });
  await prisma.firstWinBuild.update({
    where: { id: build.id },
    data: {
      costUsd: { increment: input.usd },
      buildMinutes: { increment: input.minutes },
      ...(input.used.length > 0 ? { partsUsed: json(input.used) } : {}),
    },
  });
  return true;
}

/** Approved parts for the build machine, most used first. */
export async function approvedParts() {
  const parts = await prisma.firstWinPart.findMany({
    where: { status: "approved" },
    orderBy: [{ uses: "desc" }, { createdAt: "desc" }],
    take: LIBRARY_FOR_BUILDS,
    select: { id: true, name: true, solves: true, how: true, files: true },
  });
  let size = 0;
  return parts.filter((part) => (size += JSON.stringify(part).length) <= MAX_LIBRARY_BYTES);
}

/** Every part without its code, which can be large. */
export const listParts = () =>
  prisma.firstWinPart.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    select: { id: true, name: true, solves: true, how: true, status: true, uses: true },
  });

export const readPart = (id: string) => prisma.firstWinPart.findUnique({ where: { id } });

export async function judgePart(id: string, status: "approved" | "rejected"): Promise<boolean> {
  const { count } = await prisma.firstWinPart.updateMany({ where: { id }, data: { status } });
  return count > 0;
}

import type { FirstWinBuild, FirstWinFile, Prisma } from "@prisma/client";

import type { Brief } from "@/lib/first-win/brief-schema";
import type { Contact } from "@/lib/first-win/contact";
import type { Turn } from "@/lib/first-win/interview";
import type { CheckResult } from "@/lib/first-win/lease";
import type { FitReason } from "@/lib/first-win/qualify";

/** File details without the bytes. Bytes are only ever read by the runner's download route. */
export const FILE_FIELDS = {
  id: true,
  name: true,
  about: true,
  mime: true,
  bytes: true,
  sha256: true,
  expiresAt: true,
} as const satisfies Prisma.FirstWinFileSelect;
export type FileInfo = Pick<FirstWinFile, keyof typeof FILE_FIELDS>;

export const WITH_FILES = {
  files: { select: FILE_FIELDS, orderBy: { createdAt: "asc" } },
} as const satisfies Prisma.FirstWinBuildInclude;
export type BuildRecord = FirstWinBuild & { files: FileInfo[] };

export const json = (value: unknown): Prisma.InputJsonValue => value as Prisma.InputJsonValue;

// These columns are only written by this folder, after validation.
export const turnsOf = (build: FirstWinBuild) => build.turns as unknown as Turn[];
export const briefOf = (build: FirstWinBuild) => build.brief as unknown as Brief | null;
export const contactOf = (build: FirstWinBuild) => build.contact as unknown as Contact | null;
export const fitReasonsOf = (build: FirstWinBuild) => build.fitReasons as unknown as FitReason[];
export const checksOf = (build: FirstWinBuild) => build.checks as unknown as CheckResult[];

/** Company and title for an email to Nolan. */
export function headline(build: FirstWinBuild): { company: string; title: string } {
  return {
    company: contactOf(build)?.company ?? "Unknown company",
    title: briefOf(build)?.firstWin.title ?? "No brief yet",
  };
}

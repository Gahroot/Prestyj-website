/**
 * Evidence for a daily candidate that was drafted but failed a gate. Quarantined copies live
 * under data/growth/quarantine (never content/blog), so they are kept for review but never published.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { GROWTH_DATA_DIR } from "./contracts";

export const QUARANTINE_DIR = `${GROWTH_DATA_DIR}/quarantine`;

export type QuarantineArtifact = { name: string; content: string };

export type QuarantineInput = {
  at: string;
  stage: "content-repo-gates" | "pre-publish-gates";
  slug: string;
  opportunityId: string | null;
  reasons: string[];
  artifacts: QuarantineArtifact[];
};

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");
// .txt keeps quarantined MDX/patches out of the MDX loader, prettier and every linter.
const fileName = (name: string): string => `${name.replace(/[^a-zA-Z0-9.-]+/g, "__")}.txt`;

/**
 * Writes every artifact plus record.json and reads each back before returning, so callers may
 * only discard the originals once the evidence is known to be on disk. Never overwrites.
 */
export function quarantineCandidate(
  root: string,
  input: QuarantineInput,
): { dir: string; files: string[] } {
  const base = `${input.at.slice(0, 10)}-${input.slug.replace(/[^a-z0-9-]+/g, "-") || "candidate"}`;
  let dir = `${QUARANTINE_DIR}/${base}`;
  for (let n = 2; existsSync(path.join(root, dir)); n++) dir = `${QUARANTINE_DIR}/${base}-${n}`;
  mkdirSync(path.join(root, dir), { recursive: true });
  const artifacts = input.artifacts.map((artifact) => {
    const file = `${dir}/${fileName(artifact.name)}`;
    writeFileSync(path.join(root, file), artifact.content);
    return { name: artifact.name, file, sha256: sha256(artifact.content) };
  });
  const record = `${JSON.stringify({ ...input, artifacts, published: false }, null, 2)}\n`;
  writeFileSync(path.join(root, dir, "record.json"), record);
  for (const artifact of artifacts)
    if (sha256(readFileSync(path.join(root, artifact.file), "utf8")) !== artifact.sha256)
      throw new Error(`quarantine evidence did not verify: ${artifact.file}`);
  return { dir, files: [...artifacts.map((a) => a.file), `${dir}/record.json`] };
}

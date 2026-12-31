import type { LibraryPart, NewPart } from "./api";

/** Runs inside a locked-down container and prints the build's parts folder as JSON. */
export const READ_PARTS = `
const fs = require("fs"), path = require("path"), root = "/workspace/parts";
const out = { parts: [], used: [] };
const list = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
const read = (file) => fs.lstatSync(file).isFile() && fs.statSync(file).size <= 100000 ? fs.readFileSync(file, "utf8") : null;
try { const used = JSON.parse(read(path.join(root, "used.json"))); if (Array.isArray(used)) out.used = used.filter((x) => typeof x === "string").slice(0, 40); } catch {}
for (const entry of list(root).filter((e) => e.isDirectory()).slice(0, 12)) {
  const dir = path.join(root, entry.name), files = [];
  let ok = true, size = 0;
  const walk = (at) => { for (const e of list(at)) {
    const file = path.join(at, e.name);
    if (e.name === "node_modules" || e.isSymbolicLink()) { ok = false; continue; }
    if (e.isDirectory()) { walk(file); continue; }
    const text = read(file), rel = path.relative(dir, file);
    if (rel === "part.json") continue;
    if (text === null || text.includes("\\0")) { ok = false; continue; }
    size += text.length; files.push({ path: rel, text });
  } };
  walk(dir);
  try {
    const card = JSON.parse(read(path.join(dir, "part.json")));
    if (ok && size <= 200000 && files.length && files.length <= 30) out.parts.push({ name: String(card.name), solves: String(card.solves), how: String(card.how), files });
  } catch {}
}
console.log(JSON.stringify(out));
`;

const plain = (text: string): string => text.toLowerCase().replace(/\s+/g, " ").trim();
/** Everyday words a spreadsheet and a program may well share. */
const COMMON = /^(?:[a-z]{1,12}|\d{1,4}|(?:19|20)\d\d-\d\d-\d\d)$/;

/** Values from a client's files that must never appear in a shared part. */
export function privateValues(sources: string[]): string[] {
  const values = new Set<string>();
  for (const source of sources) {
    // The first line of a table names its columns, which are fine to share.
    for (const line of source.split("\n").slice(1)) {
      for (const cell of line.split(/[,;|\t"]/)) {
        const value = plain(cell);
        if (value.length >= 5 && value.length <= 200 && !COMMON.test(value)) values.add(value);
      }
    }
  }
  return [...values];
}

/** Keeps only parts with none of the client's values and a shape the site accepts. */
export function shareable(parts: NewPart[], values: string[]): NewPart[] {
  const safePath = /^(?!.*\.\.)[\w][\w./-]{0,59}$/;
  return parts.filter((part) => {
    const text = plain(
      [part.name, part.solves, part.how, ...part.files.map((f) => `${f.path} ${f.text}`)].join(" "),
    );
    return (
      part.name.trim().length >= 3 &&
      part.name.length <= 80 &&
      part.solves.trim().length >= 3 &&
      part.solves.length <= 400 &&
      part.how.trim().length >= 3 &&
      part.how.length <= 1500 &&
      part.files.every((file) => safePath.test(file.path)) &&
      !values.some((value) => text.includes(value))
    );
  });
}

/** Approved parts as files for a new build, with an index to choose from. */
export function libraryFiles(parts: LibraryPart[]): { path: string; data: string }[] {
  if (parts.length === 0) return [];
  const index = parts.map(({ files, ...card }, i) => ({
    ...card,
    folder: `library/${i + 1}`,
    files: files.map((file) => file.path),
  }));
  return [
    { path: "library/index.json", data: JSON.stringify(index, null, 2) },
    ...parts.flatMap((part, i) =>
      part.files.map((file) => ({ path: `library/${i + 1}/${file.path}`, data: file.text })),
    ),
  ];
}

import { createHash } from "node:crypto";

import {
  FILE_TYPE_ERROR,
  FILE_TYPES,
  fileExtension,
  MAX_FILE_BYTES,
  type FileExtension,
} from "@/lib/first-win/file-rules";

export type CheckedFile = {
  name: string;
  mime: string;
  bytes: number;
  sha256: string;
};
export type FileCheck = { ok: true; file: CheckedFile } | { ok: false; error: string };

const MAX_ZIP_ENTRIES = 3_000;
/** A small zip can unpack to something enormous. Refuse it before anyone opens it. */
const MAX_UNPACKED_BYTES = 150 * 1024 * 1024;

export function safeFileName(raw: string, extension: FileExtension): string {
  const base = raw.split(/[\\/]/).at(-1) ?? "";
  const stem = base
    .slice(0, base.lastIndexOf("."))
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N} ._()-]/gu, "")
    .replace(/\s+/g, " ")
    .replace(/^[ .]+|[ .]+$/g, "")
    .slice(0, 100)
    .trim();
  return `${stem || "file"}.${extension}`;
}

type ZipEntry = { name: string; unpacked: number; encrypted: boolean };

/** Reads a zip's directory without unpacking anything. Null when it isn't a sound zip. */
function zipEntries(data: Buffer): ZipEntry[] | null {
  if (data.length < 22 || data.readUInt32LE(0) !== 0x04034b50) return null;
  let end = -1;
  for (let at = data.length - 22; at >= Math.max(0, data.length - 65_557); at--) {
    if (data.readUInt32LE(at) === 0x06054b50) {
      end = at;
      break;
    }
  }
  if (end < 0) return null;
  const count = data.readUInt16LE(end + 10);
  let at = data.readUInt32LE(end + 16);
  if (count === 0 || count > MAX_ZIP_ENTRIES) return null;
  const entries: ZipEntry[] = [];
  for (let index = 0; index < count; index++) {
    if (at + 46 > end || data.readUInt32LE(at) !== 0x02014b50) return null;
    const nameLength = data.readUInt16LE(at + 28);
    entries.push({
      name: data.toString("utf8", at + 46, at + 46 + nameLength),
      unpacked: data.readUInt32LE(at + 24),
      encrypted: (data.readUInt16LE(at + 8) & 1) === 1,
    });
    at += 46 + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return entries;
}

function isOfficeFile(data: Buffer, mainPart: string): boolean {
  const entries = zipEntries(data);
  if (!entries) return false;
  const names = new Set(entries.map((entry) => entry.name));
  return (
    names.has("[Content_Types].xml") &&
    names.has(mainPart) &&
    !entries.some((entry) => entry.encrypted || /vbaProject\.bin$/i.test(entry.name)) &&
    entries.reduce((total, entry) => total + entry.unpacked, 0) <= MAX_UNPACKED_BYTES
  );
}

/** Decodes real text. Null when the bytes are something else wearing a text extension. */
function readText(data: Buffer, markup = false): string | null {
  let text: string;
  if ((data[0] === 0xff && data[1] === 0xfe) || (data[0] === 0xfe && data[1] === 0xff)) {
    text = new TextDecoder(data[0] === 0xff ? "utf-16le" : "utf-16be").decode(data);
  } else {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    } catch {
      // Excel still saves plenty of CSV files this way.
      text = new TextDecoder("windows-1252").decode(data);
    }
  }
  if (/[\u0000-\u0008\u000E-\u001A\u001C-\u001F]/.test(text)) return null;
  const start = text.trimStart().slice(0, 200);
  if (/^(?:%PDF-|<script|<\?php|#!)/i.test(start)) return null;
  if (!markup && /^(?:<!doctype html|<html)/i.test(start)) return null;
  return text.trim() ? text : null;
}

function contentMatches(extension: FileExtension, data: Buffer): boolean {
  switch (extension) {
    case "pdf":
      return data.subarray(0, 5).toString("latin1") === "%PDF-" && data.includes("%%EOF");
    case "xlsx":
      return isOfficeFile(data, "xl/workbook.xml");
    case "docx":
      return isOfficeFile(data, "word/document.xml");
    case "json": {
      const text = readText(data);
      if (text === null) return false;
      try {
        const value: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
        return typeof value === "object" && value !== null;
      } catch {
        return false;
      }
    }
    case "xls":
      // The old Excel format, or a web page or table saved as .xls, which older systems often do.
      return (
        data.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex")) ||
        /[<\t,;]/.test(readText(data, true)?.slice(0, 20_000) ?? "")
      );
    case "xml":
    case "html":
    case "htm":
      return /^\uFEFF?\s*</.test(readText(data, true) ?? "");
    case "png":
      return data.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
    case "jpg":
    case "jpeg":
      return data.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
    case "tsv":
    case "csv": {
      const text = readText(data);
      return text !== null && /[,;\t|]/.test(text.slice(0, 20_000));
    }
    case "txt":
      return readText(data) !== null;
  }
}

export function checkFile(rawName: string, data: Buffer): FileCheck {
  const extension = fileExtension(rawName);
  if (!extension) return { ok: false, error: FILE_TYPE_ERROR };
  if (data.length === 0) return { ok: false, error: "That file is empty." };
  if (data.length > MAX_FILE_BYTES) return { ok: false, error: "That file is over 4 MB." };
  if (!contentMatches(extension, data)) {
    return {
      ok: false,
      error: `We couldn't read that as a .${extension} file. Export it again without a password, or save it as a PDF.`,
    };
  }
  return {
    ok: true,
    file: {
      name: safeFileName(rawName, extension),
      mime: FILE_TYPES[extension],
      bytes: data.length,
      sha256: createHash("sha256").update(data).digest("hex"),
    },
  };
}

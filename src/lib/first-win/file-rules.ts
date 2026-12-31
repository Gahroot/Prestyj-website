/** Upload limits and wording shared by the page and the server. */
export const MAX_FILES = 3;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
/** Deleted by the daily clean-up, so files are always gone inside the promised 30 days. */
export const FILE_RETENTION_DAYS = 28;

export const FILE_TYPES = {
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
  txt: "text/plain",
  json: "application/json",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  tsv: "text/tab-separated-values",
  xml: "application/xml",
  html: "text/html",
  htm: "text/html",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
} as const;
export const FILE_TYPE_ERROR =
  "We can't read that kind of file. Save it as Excel, CSV or PDF, or send a screenshot of it.";
export type FileExtension = keyof typeof FILE_TYPES;
export const FILE_ACCEPT = Object.keys(FILE_TYPES)
  .map((extension) => `.${extension}`)
  .join(",");

export function fileExtension(name: string): FileExtension | null {
  const extension = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  return name.includes(".") && Object.hasOwn(FILE_TYPES, extension)
    ? (extension as FileExtension)
    : null;
}

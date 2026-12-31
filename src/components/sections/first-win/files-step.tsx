"use client";

import { useRef, useState, type FormEvent, type ReactElement } from "react";
import { Plus, X } from "lucide-react";

import {
  Muted,
  SelectField,
  StepTitle,
  TextField,
  type StepProps,
} from "@/components/sections/first-win/parts";
import { Button } from "@/components/ui/button";
import type { Brief } from "@/lib/first-win/brief-schema";
import {
  FILE_ACCEPT,
  FILE_TYPE_ERROR,
  fileExtension,
  MAX_FILE_BYTES,
  MAX_FILES,
} from "@/lib/first-win/file-rules";

const EXPORTS = ["Excel or CSV", "PDF only", "Excel, CSV and PDF", "Not sure"] as const;
const ROLES = [
  { value: "current", label: "We use it now" },
  { value: "legacy", label: "An older one we still need things from" },
] as const;

type Row = Brief["software"][number] & { key: number };

function SoftwarePart({
  view,
  busy,
  act,
  onSaved,
}: StepProps & { onSaved: () => void }): ReactElement {
  const nextKey = useRef(100);
  const [rows, setRows] = useState<Row[]>(() => {
    const known = view.brief?.software ?? [];
    return known.length > 0
      ? known.map((item, key) => ({ ...item, exports: item.exports || "Not sure", key }))
      : [{ key: 0, name: "", role: "current", exports: "Excel or CSV" }];
  });
  const [error, setError] = useState("");

  const change = (key: number, part: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...part } : row)));

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const software = rows
      .filter((row) => row.name.trim().length >= 2)
      .map(({ name, role, exports }) => ({ name, role, exports }));
    if (software.length === 0) {
      setError("Name at least one. A spreadsheet counts.");
      document.getElementById(`fw-software-${rows[0]?.key}`)?.focus();
      return;
    }
    setError("");
    if ((await act("software", { software })).ok) onSaved();
  };

  return (
    <form onSubmit={submit} noValidate>
      <StepTitle>What do you use for this now?</StepTitle>
      <Muted className="mt-2">
        List the programs and spreadsheets involved, old ones too. You don&apos;t have to replace
        any of it.
      </Muted>
      <div className="mt-6 space-y-6">
        {rows.map((row, index) => (
          <fieldset key={row.key} className="space-y-4 border-t pt-5">
            <legend className="sr-only">Program {index + 1}</legend>
            <TextField
              id={`fw-software-${row.key}`}
              label="Name"
              value={row.name}
              maxLength={80}
              error={index === 0 ? error || undefined : undefined}
              onChange={(event) => change(row.key, { name: event.target.value })}
            />
            <SelectField
              id={`fw-role-${row.key}`}
              label="Do you still use it?"
              value={row.role}
              options={ROLES}
              onChange={(event) =>
                change(row.key, { role: event.target.value === "legacy" ? "legacy" : "current" })
              }
            />
            <SelectField
              id={`fw-exports-${row.key}`}
              label="What can you save a report as?"
              value={row.exports}
              options={[...new Set([...EXPORTS, row.exports])].map((value) => ({
                value,
                label: value,
              }))}
              onChange={(event) => change(row.key, { exports: event.target.value })}
            />
            {rows.length > 1 ? (
              <Button
                type="button"
                variant="ghost"
                className="h-11"
                onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}
              >
                <X aria-hidden="true" /> Remove{row.name ? ` ${row.name}` : ""}
              </Button>
            ) : null}
          </fieldset>
        ))}
      </div>
      {rows.length < 8 ? (
        <Button
          type="button"
          variant="outline"
          className="mt-5 h-11"
          onClick={() => {
            const key = nextKey.current++;
            setRows((current) => [
              ...current,
              { key, name: "", role: "current", exports: "Excel or CSV" },
            ]);
          }}
        >
          <Plus aria-hidden="true" /> Add another
        </Button>
      ) : null}
      <Button type="submit" size="lg" className="mt-6 h-12 w-full" disabled={busy}>
        {busy ? "Saving…" : "Next"}
      </Button>
    </form>
  );
}

function fileSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function UploadPart({ view, busy, act, onBack }: StepProps & { onBack: () => void }): ReactElement {
  const [consent, setConsent] = useState(view.files.length > 0);
  const [error, setError] = useState("");
  const full = view.files.length >= MAX_FILES;

  const upload = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("file");
    if (!(file instanceof File) || !file.name) return setError("Choose a file first.");
    if (!fileExtension(file.name)) {
      return setError(FILE_TYPE_ERROR);
    }
    if (file.size > MAX_FILE_BYTES) {
      return setError("That file is over 4 MB. Try a shorter date range or one client.");
    }
    if (!consent) return setError("Tick the box to say you're allowed to share it.");
    setError("");
    const body = new FormData();
    body.set("file", file);
    body.set("about", String(new FormData(form).get("about") ?? ""));
    body.set("consent", "yes");
    if ((await act("files", body)).ok) form.reset();
  };

  return (
    <>
      <StepTitle>Want to see it with your own numbers?</StepTitle>
      <Muted className="mt-2">
        Send up to {MAX_FILES} reports or spreadsheets you&apos;d use to do this by hand. No files
        handy? Skip this and we&apos;ll use made-up sample data.
      </Muted>

      <div className="mt-5 space-y-3 border-t pt-5 text-sm leading-6">
        <h3 className="text-base">How to get them</h3>
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Open the program and run the report you already use.</li>
          <li>Look for Export, Download or Save as. Pick Excel or CSV if you can.</li>
          <li>If it won&apos;t export, print the report to a PDF.</li>
        </ol>
        <h3 className="pt-2 text-base">What to take out first</h3>
        <p>
          Social security, bank and card numbers, passwords, health details and anything else you
          wouldn&apos;t email. Swap real names for made-up ones if you like. Leave the column names
          and the layout as they are.
        </p>
      </div>

      {view.files.length > 0 ? (
        <ul className="mt-6 border-b" aria-label="Files added">
          {view.files.map((file) => (
            <li key={file.id} className="flex items-center justify-between gap-3 border-t py-2">
              <span className="min-w-0 text-sm leading-6 break-words">
                {file.name}
                <span className="text-muted-foreground block">
                  {file.about ? `${file.about}, ` : ""}
                  {fileSize(file.bytes)}
                </span>
              </span>
              <Button
                type="button"
                variant="ghost"
                className="size-11"
                aria-label={`Remove ${file.name}`}
                disabled={busy}
                onClick={() => void act(`files/${file.id}`, undefined, "DELETE")}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {full ? null : (
        <form onSubmit={upload} noValidate className="mt-6 space-y-4">
          <TextField
            id="fw-file"
            name="file"
            type="file"
            accept={FILE_ACCEPT}
            label={view.files.length > 0 ? "Add another file (optional)" : "File"}
            help="Excel, CSV, PDF, Word or almost any export. A screenshot works too. Up to 4 MB each."
          />
          <TextField
            id="fw-about"
            name="about"
            label="What is it? (optional)"
            placeholder="For example: open invoices for November"
            maxLength={200}
          />
          <label className="flex items-start gap-3 py-1 text-sm leading-6">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="accent-primary mt-1 size-5 shrink-0"
            />
            <span>I&apos;m allowed to share these, and I&apos;ve taken out sensitive details.</span>
          </label>
          <p role="alert" className="text-destructive text-sm empty:hidden">
            {error}
          </p>
          <Button
            type="submit"
            size="lg"
            variant={view.files.length > 0 ? "outline" : "default"}
            className="h-12 w-full"
            disabled={busy}
          >
            {busy ? "Adding…" : "Add this file"}
          </Button>
        </form>
      )}

      {view.files.length > 0 ? (
        <Button
          type="button"
          size="lg"
          className="mt-3 h-12 w-full"
          disabled={busy}
          onClick={() => void act("files-ready")}
        >
          That&apos;s everything. Pick a time
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="mt-3 h-12 w-full"
          disabled={busy}
          onClick={() => void act("files-ready")}
        >
          Skip this and use sample data
        </Button>
      )}
      <Button type="button" variant="ghost" className="mt-2 h-11 w-full" onClick={onBack}>
        Change this list
      </Button>
      <Muted className="text-xs leading-5">
        We use these files only for this build. They&apos;re deleted within 30 days, or sooner if
        you ask.
      </Muted>
    </>
  );
}

export function FilesStep(props: StepProps): ReactElement {
  const [part, setPart] = useState<"software" | "upload">(
    props.view.files.length > 0 ? "upload" : "software",
  );
  const go = (next: "software" | "upload") => {
    setPart(next);
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>("#main-content [data-step-title]")?.focus(),
    );
  };
  return part === "software" ? (
    <SoftwarePart {...props} onSaved={() => go("upload")} />
  ) : (
    <UploadPart {...props} onBack={() => go("software")} />
  );
}

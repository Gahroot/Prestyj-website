"use client";

import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type ReactElement,
} from "react";
import { FileText, Plus, Upload, X } from "lucide-react";

import {
  Muted,
  SelectField,
  StepTitle,
  TextField,
  type StepProps,
} from "@/components/sections/first-win/parts";
import styles from "@/components/sections/first-win/first-win.module.css";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Brief } from "@/lib/first-win/brief-schema";
import {
  FILE_ACCEPT,
  FILE_TYPE_ERROR,
  fileExtension,
  MAX_FILE_BYTES,
  MAX_FILES,
} from "@/lib/first-win/file-rules";
import { cn } from "@/lib/utils";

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

function problemWith(file: File): string | null {
  if (!fileExtension(file.name)) return `${file.name}: ${FILE_TYPE_ERROR}`;
  if (file.size > MAX_FILE_BYTES) {
    return `${file.name} is over 4 MB. Try a shorter date range or one client.`;
  }
  return file.size === 0 ? `${file.name} is empty.` : null;
}

function FileRow({
  name,
  note,
  busy,
  onRemove,
}: {
  name: string;
  note: string;
  busy: boolean;
  onRemove: () => void;
}): ReactElement {
  return (
    <li className="bg-card flex items-center gap-3 rounded-lg border py-1.5 pr-1.5 pl-4">
      <FileText aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
      <span className="min-w-0 flex-1 text-sm leading-6 break-words">
        {name}
        <span className="text-muted-foreground block">{note}</span>
      </span>
      <Button
        type="button"
        variant="ghost"
        className="size-11"
        aria-label={`Remove ${name}`}
        disabled={busy}
        onClick={onRemove}
      >
        <X aria-hidden="true" />
      </Button>
    </li>
  );
}

function UploadPart({ view, busy, act, onBack }: StepProps & { onBack: () => void }): ReactElement {
  const [chosen, setChosen] = useState<File[]>([]);
  const [about, setAbout] = useState("");
  const [consent, setConsent] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const room = MAX_FILES - view.files.length - chosen.length;
  const hasFiles = view.files.length + chosen.length > 0;

  // A file dropped just outside the box would otherwise open in the browser and lose the page.
  useEffect(() => {
    const ignore = (event: globalThis.DragEvent) => event.preventDefault();
    window.addEventListener("dragover", ignore);
    window.addEventListener("drop", ignore);
    return () => {
      window.removeEventListener("dragover", ignore);
      window.removeEventListener("drop", ignore);
    };
  }, []);

  const choose = (picked: FileList | null): void => {
    const files = [...(picked ?? [])];
    if (files.length === 0 || busy) return;
    const good = files.filter((file) => !problemWith(file));
    const problem = files.map(problemWith).find(Boolean);
    setChosen((current) => [...current, ...good.slice(0, Math.max(0, room))]);
    setError(problem ?? (good.length > room ? `You can send up to ${MAX_FILES} files.` : ""));
  };
  const drop = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    setDragging(false);
    choose(event.dataTransfer.files);
  };

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (chosen.length > 0 && !consent) {
      setError("Tick the box to say you're allowed to share these.");
      document.getElementById("fw-consent")?.focus();
      return;
    }
    setError("");
    for (const file of chosen) {
      const body = new FormData();
      body.set("file", file);
      body.set("about", about);
      body.set("consent", "yes");
      if (!(await act("files", body)).ok) return;
      setChosen((current) => current.filter((item) => item !== file));
    }
    await act("files-ready");
  };

  return (
    <form onSubmit={submit} noValidate>
      <StepTitle>Want to see it with your own numbers?</StepTitle>
      <Muted className="mt-2">
        Add a report or spreadsheet you use for this now. No file handy? Skip it and we&apos;ll use
        made-up sample data.
      </Muted>

      {room > 0 ? (
        <label
          htmlFor="fw-file"
          onDragEnter={() => setDragging(true)}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setDragging(false);
            }
          }}
          onDrop={drop}
          className={cn(
            styles.drop,
            "bg-card text-foreground hover:bg-muted mt-6",
            dragging && styles.dropping,
          )}
        >
          <input
            id="fw-file"
            type="file"
            multiple
            accept={FILE_ACCEPT}
            disabled={busy}
            aria-describedby="fw-file-help"
            className="sr-only"
            onChange={(event) => {
              choose(event.target.files);
              event.target.value = "";
            }}
          />
          <Upload aria-hidden="true" className="size-8" />
          <span className="text-lg font-semibold">
            {dragging ? "Drop it here" : hasFiles ? "Drag another file here" : "Drag a file here"}
          </span>
          <span className={cn(buttonVariants({ size: "lg" }), "h-12 px-6 text-base")}>
            Choose a file
          </span>
          <span id="fw-file-help" className="text-muted-foreground text-sm leading-6">
            Excel, CSV, PDF, Word or a screenshot. Up to {MAX_FILES} files, 4 MB each.
          </span>
        </label>
      ) : null}

      {hasFiles ? (
        <ul className="mt-4 space-y-2" aria-label="Your files">
          {view.files.map((file) => (
            <FileRow
              key={file.id}
              name={file.name}
              note={`Added, ${fileSize(file.bytes)}`}
              busy={busy}
              onRemove={() => void act(`files/${file.id}`, undefined, "DELETE")}
            />
          ))}
          {chosen.map((file, index) => (
            <FileRow
              key={`${index}-${file.name}`}
              name={file.name}
              note={fileSize(file.size)}
              busy={busy}
              onRemove={() => setChosen((current) => current.filter((item) => item !== file))}
            />
          ))}
        </ul>
      ) : null}

      <p role="alert" className="text-destructive mt-3 text-sm leading-6 empty:hidden">
        {error}
      </p>

      {chosen.length > 0 ? (
        <div className="mt-5 space-y-4">
          <TextField
            id="fw-about"
            label="What should we look at in there? (optional)"
            placeholder="For example: open invoices for November"
            maxLength={200}
            value={about}
            onChange={(event) => setAbout(event.target.value)}
          />
          <label className="flex items-start gap-3 py-1 text-sm leading-6">
            <input
              id="fw-consent"
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="accent-primary mt-1 size-5 shrink-0"
            />
            <span>
              I&apos;m allowed to share these, and I&apos;ve taken out bank details, passwords,
              health details and anything else I wouldn&apos;t email.
            </span>
          </label>
        </div>
      ) : null}

      <Button
        type="submit"
        size="lg"
        variant={hasFiles ? "default" : "outline"}
        className="mt-4 h-12 w-full"
        disabled={busy}
      >
        {busy ? "Saving…" : hasFiles ? "Next: pick a time" : "Skip this and use sample data"}
      </Button>

      <details className="mt-5 border-t pt-2 text-sm leading-6">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium">
          How do I get a file, and what should I take out?
        </summary>
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Open the program and run the report you already use.</li>
          <li>Look for Export, Download or Save as. Pick Excel or CSV if you can.</li>
          <li>If it won&apos;t export, print the report to a PDF.</li>
        </ol>
        <p className="mt-3">
          Take out social security, bank and card numbers, passwords, health details and anything
          else you wouldn&apos;t email. Swap real names for made-up ones if you like. Leave the
          column names and the layout as they are.
        </p>
      </details>
      <Button type="button" variant="ghost" className="mt-1 h-11 w-full" onClick={onBack}>
        Change the programs you listed
      </Button>
      <Muted className="text-xs leading-5">
        We use these files only for this build. They&apos;re deleted within 30 days, or sooner if
        you ask.
      </Muted>
    </form>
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

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AdminAction } from "@/lib/first-win/admin";
import type { AdminRow } from "@/lib/first-win/admin-view";
import type { FirstWinStatus } from "@/lib/first-win/status";

const STATUS: Record<FirstWinStatus, string> = {
  interviewing: "Answering questions",
  brief_ready: "Reading their brief",
  confirmed: "Adding files",
  files_ready: "Files in, no call yet",
  booked: "Waiting to be built",
  building: "Building",
  ready: "Ready for the call",
  revealed: "Revealed",
  failed: "Failed",
  not_a_fit: "Not a fit",
  expired: "Ended",
};

const ACTIONS: Record<AdminAction, { label: string; confirm?: string }> = {
  reveal: { label: "Reveal" },
  close: {
    label: "Close",
    confirm: "Close it? The link stops working and the build is removed. This can't be undone.",
  },
  retry: { label: "Retry" },
  cancel: { label: "Cancel", confirm: "Cancel this build?" },
  delete_files: {
    label: "Delete files",
    confirm:
      "Delete their files now? This also ends the request and removes anything built from them.",
  },
};

function Time({ iso }: { iso: string }): ReactElement {
  const text = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(iso),
  );
  // The server renders its own time zone; the browser's is the one to keep.
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="mt-1 text-sm leading-6 break-words">{children}</dd>
    </div>
  );
}

function Lines({ items }: { items: readonly string[] }): ReactElement {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

function revealText(row: AdminRow): string | null {
  switch (row.revealState) {
    case "open_requested":
      return "Opening the link. This page updates by itself.";
    case "close_requested":
      return "Closing and removing the build.";
    case "closed":
      return "Closed and removed.";
    default:
      return null;
  }
}

function Request({ row }: { row: AdminRow }): ReactElement {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { brief, contact } = row;

  const run = async (action: AdminAction): Promise<void> => {
    const { confirm: question } = ACTIONS[action];
    if (question && !window.confirm(question)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/first-win/${row.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "That didn't work. Try again.");
      }
    } catch {
      setError("That didn't work. Try again.");
    }
    setBusy(false);
    router.refresh();
  };

  return (
    <article className="bg-card rounded border p-5" aria-label={contact?.company ?? "No name yet"}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold break-words">
            {contact?.company ?? "No contact details yet"}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            {row.callAt ? (
              <>
                Call: <Time iso={row.callAt} />
              </>
            ) : (
              <>
                Started <Time iso={row.createdAt} />
              </>
            )}
          </p>
        </div>
        <Badge variant={row.status === "failed" ? "destructive" : "secondary"}>
          {row.cancelRequested && row.status === "building" ? "Stopping" : STATUS[row.status]}
        </Badge>
      </div>

      {row.bookingUnverified ? (
        <p className="mt-3 text-sm">
          They booked, but Cal.com hasn&apos;t confirmed it, so nothing is queued.
        </p>
      ) : null}
      {row.error ? <p className="text-destructive mt-3 text-sm break-words">{row.error}</p> : null}
      {row.status === "building" && row.stage ? (
        <p className="mt-3 text-sm break-words">
          Attempt {row.attempt}. {row.stage}
        </p>
      ) : null}
      {revealText(row) ? (
        <p role="status" className="mt-3 text-sm">
          {revealText(row)}
        </p>
      ) : null}

      {row.privateUrl || row.publicUrl ? (
        <dl className="mt-4 space-y-3">
          {row.privateUrl ? (
            <Fact label="Private link, only for you">
              <a
                href={row.privateUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="underline"
              >
                {row.privateUrl}
              </a>
            </Fact>
          ) : null}
          {row.publicUrl ? (
            <Fact label="Link to give them on the call">
              <a
                href={row.publicUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="underline"
              >
                {row.publicUrl}
              </a>
            </Fact>
          ) : null}
        </dl>
      ) : null}

      {row.actions.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {row.actions.map((action) => (
            <Button
              key={action}
              type="button"
              className="h-11"
              variant={action === "reveal" ? "default" : "outline"}
              disabled={busy}
              onClick={() => void run(action)}
            >
              {ACTIONS[action].label}
            </Button>
          ))}
        </div>
      ) : null}
      <p role="alert" className="text-destructive mt-2 text-sm empty:hidden">
        {error}
      </p>

      {brief ? (
        <dl className="mt-5 grid gap-4 border-t pt-4 sm:grid-cols-2">
          <Fact label="First win">{brief.firstWin.title}</Fact>
          <Fact label="Who uses it">{brief.firstWin.who}</Fact>
          <Fact label="What they can do">
            <Lines items={brief.firstWin.canDo} />
          </Fact>
          <Fact label="It must never">
            <Lines items={brief.firstWin.neverDo} />
          </Fact>
          <Fact label="Today">{brief.firstWin.today}</Fact>
          <Fact label="Software">
            {brief.software.length > 0 ? (
              <Lines
                items={brief.software.map(
                  (item) =>
                    `${item.name} (${item.role === "legacy" ? "older" : "in use"})${item.exports ? `: ${item.exports}` : ""}`,
                )}
              />
            ) : (
              "Not given yet"
            )}
          </Fact>
        </dl>
      ) : null}

      <dl className="mt-4 grid gap-4 border-t pt-4 sm:grid-cols-2">
        {contact ? (
          <Fact label="Contact">
            {contact.name},{" "}
            <a href={`mailto:${contact.email}`} className="underline">
              {contact.email}
            </a>
            <Lines items={contact.facts} />
          </Fact>
        ) : null}
        {row.files.length > 0 ? (
          <Fact label="Files">
            <ul className="space-y-1">
              {row.files.map((file) => (
                <li key={file.id}>
                  {file.name} ({Math.max(1, Math.round(file.bytes / 1024))} KB)
                  {file.about ? `: ${file.about}` : ""}
                </li>
              ))}
            </ul>
            {row.files[0] ? (
              <>
                Deleted by <Time iso={row.files[0].expiresAt} />
              </>
            ) : null}
          </Fact>
        ) : row.callAt && row.status !== "expired" ? (
          <Fact label="Files">None sent. Built with sample data.</Fact>
        ) : null}
        {row.notFit.length > 0 ? (
          <Fact label="Why no free build">
            <Lines items={row.notFit} />
          </Fact>
        ) : null}
        {row.summary ? <Fact label="Build summary">{row.summary}</Fact> : null}
      </dl>

      {row.checks.length > 0 ? (
        <div className="mt-4 border-t pt-4">
          <h3 className="text-sm font-medium">
            Checks: {row.checks.filter((check) => check.pass).length} of {row.checks.length} passed
          </h3>
          <ul className="mt-2 space-y-2 text-sm leading-6">
            {row.checks.map((check, index) => (
              <li key={index} className="break-words">
                <span className={check.pass ? "font-medium" : "text-destructive font-medium"}>
                  {check.pass ? "Passed" : "Failed"}
                </span>{" "}
                {check.check}
                <span className="text-muted-foreground block">{check.evidence}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {row.answers.length > 0 ? (
        <details className="mt-4 border-t pt-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">
            Their answers
          </summary>
          <dl className="space-y-4 pt-2">
            {row.answers.map((item, index) => (
              <Fact key={index} label={item.question}>
                <span className="whitespace-pre-line">{item.answer}</span>
              </Fact>
            ))}
          </dl>
        </details>
      ) : null}
    </article>
  );
}

export function FirstWinAdmin({
  rows,
  buildsOn,
}: {
  rows: AdminRow[];
  buildsOn: boolean;
}): ReactElement {
  const router = useRouter();
  const waiting = rows.some(
    (row) => row.revealState === "open_requested" || row.revealState === "close_requested",
  );

  // Quick while a link is opening, because someone is on the call. Slow otherwise.
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), waiting ? 3_000 : 30_000);
    return () => clearInterval(timer);
  }, [router, waiting]);

  return (
    <main id="main-content" className="bg-background min-h-screen">
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-10">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">First Win requests</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              {rows.length} in total. Booked calls come first.
            </p>
          </div>
          <Link href="/admin/affiliates" className="flex min-h-11 items-center text-sm underline">
            Affiliates
          </Link>
        </header>
        {buildsOn ? null : (
          <p className="rounded border p-4 text-sm">
            Builds are switched off. Requests still come in and wait. Set FIRST_WIN_BUILDS_ENABLED
            to true to start building.
          </p>
        )}
        {rows.length === 0 ? <p className="text-sm">No requests yet.</p> : null}
        {rows.map((row) => (
          <Request key={row.id} row={row} />
        ))}
      </div>
    </main>
  );
}

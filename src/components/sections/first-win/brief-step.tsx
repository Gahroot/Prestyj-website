"use client";

import { useState, type FormEvent, type ReactElement, type ReactNode } from "react";

import {
  List,
  Muted,
  StepTitle,
  TextArea,
  TextField,
  type StepProps,
} from "@/components/sections/first-win/parts";
import { Button } from "@/components/ui/button";
import { briefEditSchema } from "@/lib/first-win/brief-schema";
import type { ProspectView } from "@/lib/first-win/view";

type ShownBrief = NonNullable<ProspectView["brief"]>;

function Part({ title, children }: { title: string; children: ReactNode }): ReactElement {
  return (
    <div className="border-t py-4">
      <h3 className="text-sm font-medium">{title}</h3>
      {children}
    </div>
  );
}

export function BriefText({ brief }: { brief: ShownBrief }): ReactElement {
  const { firstWin } = brief;
  return (
    <div className="mt-6">
      <Part title="Who uses it">
        <p className="mt-2 text-sm leading-6">{firstWin.who}</p>
      </Part>
      <Part title="What they can do">
        <List items={firstWin.canDo} />
      </Part>
      <Part title="How it works today">
        <p className="mt-2 text-sm leading-6">{firstWin.today}</p>
      </Part>
      {firstWin.neverDo.length > 0 ? (
        <Part title="What it must never do">
          <List items={firstWin.neverDo} />
        </Part>
      ) : null}
      <Part title="How you'll know it works">
        <List items={brief.passChecks} />
      </Part>
      {brief.laterWins.length > 0 ? (
        <Part title="What comes after">
          <ul className="mt-2 space-y-2 text-sm leading-6">
            {brief.laterWins.map((win) => (
              <li key={win.title}>
                {win.title}
                <span className="text-muted-foreground block">{win.why}</span>
              </li>
            ))}
          </ul>
        </Part>
      ) : null}
    </div>
  );
}

export function BriefStep({ view, busy, act }: StepProps): ReactElement | null {
  const [editing, setEditing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { brief } = view;
  if (!brief) return null;
  const { firstWin } = brief;

  const save = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "");
    const lines = (name: string) => text(name).split("\n");
    const parsed = briefEditSchema.safeParse({
      firstWin: {
        title: text("title"),
        who: text("who"),
        canDo: lines("canDo"),
        today: text("today"),
        neverDo: lines("neverDo"),
      },
      passChecks: lines("passChecks"),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] === "firstWin" ? issue.path[1] : issue.path[0])] ??=
          issue.message;
      }
      setErrors(next);
      form.querySelector<HTMLElement>(`[name="${Object.keys(next)[0]}"]`)?.focus();
      return;
    }
    setErrors({});
    await act("brief", parsed.data);
  };

  if (editing) {
    return (
      <form onSubmit={save} noValidate>
        <StepTitle>Change anything that isn&apos;t right.</StepTitle>
        <div className="mt-6 space-y-5">
          <TextField
            id="fw-title"
            name="title"
            label="What we build first"
            defaultValue={firstWin.title}
            maxLength={110}
            error={errors.title}
          />
          <TextField
            id="fw-who"
            name="who"
            label="Who uses it"
            defaultValue={firstWin.who}
            maxLength={140}
            error={errors.who}
          />
          <TextArea
            id="fw-canDo"
            name="canDo"
            label="What they can do"
            help="One per line, up to 6."
            rows={5}
            defaultValue={firstWin.canDo.join("\n")}
            error={errors.canDo}
          />
          <TextArea
            id="fw-today"
            name="today"
            label="How it works today"
            rows={5}
            maxLength={700}
            defaultValue={firstWin.today}
            error={errors.today}
          />
          <TextArea
            id="fw-neverDo"
            name="neverDo"
            label="What it must never do"
            help="One per line, up to 6."
            rows={4}
            defaultValue={firstWin.neverDo.join("\n")}
            error={errors.neverDo}
          />
          <TextArea
            id="fw-passChecks"
            name="passChecks"
            label="How you'll know it works"
            help="One per line, 3 to 6. Write things you could see for yourself on the call."
            rows={6}
            defaultValue={brief.passChecks.join("\n")}
            error={errors.passChecks}
          />
        </div>
        <Button type="submit" size="lg" className="mt-6 h-12 w-full" disabled={busy}>
          {busy ? "Saving…" : "Save and continue"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="lg"
          className="mt-2 h-11 w-full"
          disabled={busy}
          onClick={() => setEditing(false)}
        >
          Cancel changes
        </Button>
      </form>
    );
  }

  return (
    <>
      <StepTitle>{firstWin.title}</StepTitle>
      {brief.oneLine !== firstWin.title ? <Muted className="mt-2">{brief.oneLine}</Muted> : null}
      <BriefText brief={brief} />
      <Button
        type="button"
        size="lg"
        className="mt-2 h-12 w-full"
        disabled={busy}
        onClick={() => void act("brief", { firstWin, passChecks: brief.passChecks })}
      >
        {busy ? "Saving…" : "Yes, build this"}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="mt-2 h-12 w-full"
        disabled={busy}
        onClick={() => setEditing(true)}
      >
        Change something
      </Button>
    </>
  );
}

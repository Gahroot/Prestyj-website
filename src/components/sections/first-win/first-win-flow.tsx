"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";

import { PrivacyChoicesButton } from "@/components/privacy/tracking-consent";
import { send, type Reply } from "@/components/sections/first-win/api";
import { BookingStep } from "@/components/sections/first-win/booking-step";
import { BriefStep } from "@/components/sections/first-win/brief-step";
import { ContactStep } from "@/components/sections/first-win/contact-step";
import { DoneStep, ExpiredStep, NotAFitStep } from "@/components/sections/first-win/end-steps";
import { FilesStep } from "@/components/sections/first-win/files-step";
import type { StepProps } from "@/components/sections/first-win/parts";
import { QuestionStep } from "@/components/sections/first-win/question-step";
import styles from "@/components/sections/first-win/first-win.module.css";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { ProspectView, Step } from "@/lib/first-win/view";
import { cn } from "@/lib/utils";
import "@/components/layout/editorial.css";

const STEPS: Record<Step, (props: StepProps) => ReactElement | null> = {
  interview: QuestionStep,
  contact: ContactStep,
  brief: BriefStep,
  files: FilesStep,
  booking: BookingStep,
  done: DoneStep,
  not_a_fit: NotAFitStep,
  expired: ExpiredStep,
};

function canGoBack(view: ProspectView): boolean {
  if (view.step === "interview") return view.turn > 1;
  if (view.step === "booking") return !view.booking?.beingChecked;
  return view.step === "contact" || view.step === "files";
}

function Progress({ number, total }: { number: number; total: number }): ReactElement {
  return (
    <div className={styles.dots} role="img" aria-label={`Question ${number} of ${total}`}>
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          data-state={index + 1 === number ? "now" : index + 1 < number ? "done" : "next"}
        />
      ))}
    </div>
  );
}

/** Shows whichever step the server says this visitor is on, so a refresh never loses anything. */
export function FirstWinFlow({
  initial,
  details,
}: {
  initial: ProspectView;
  /** The full explanation, one tap away so the question stays alone on the page. */
  details: ReactNode;
}): ReactElement {
  const [view, setView] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [moved, setMoved] = useState(false);
  const working = useRef(false);
  const frame = useRef<HTMLElement>(null);
  const place = `${view.step}-${view.step === "interview" ? view.turn : ""}`;

  useEffect(() => {
    let active = true;
    void send("session", undefined, "GET").then((reply) => {
      if (active && !working.current && reply.view) setView(reply.view);
    });
    return () => {
      active = false;
    };
  }, []);

  // Move focus with the step so people can type straight away and screen readers
  // read the new question, which labels the answer box.
  useEffect(() => {
    if (!moved) return;
    const target =
      frame.current?.querySelector<HTMLElement>("[data-answer]") ??
      frame.current?.querySelector<HTMLElement>("[data-step-title]");
    target?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [moved, place]);

  const act = useCallback<StepProps["act"]>(async (path, body, method = "POST"): Promise<Reply> => {
    if (working.current) return { ok: false };
    working.current = true;
    setBusy(true);
    setError("");
    const reply = await send(path, body, method);
    working.current = false;
    setBusy(false);
    if (reply.view) {
      setMoved(true);
      setView(reply.view);
    }
    if (!reply.ok) setError(reply.error ?? "");
    return reply;
  }, []);

  const Current = STEPS[view.step];
  const { question } = view;
  return (
    <div className={cn("editorial-theme editorial-site", styles.stage)}>
      <a className="editorial-skip-link" href="#main-content">
        Skip to content
      </a>
      <header className={styles.bar}>
        <p className="font-heading text-primary text-xl font-bold">PRESTYJ</p>
        {question ? <Progress number={question.number} total={question.total} /> : null}
      </header>
      <main
        ref={frame}
        id="main-content"
        className={cn(styles.main, question && styles.asking)}
        aria-busy={busy}
      >
        <Current key={place} view={view} busy={busy} act={act} />
        <p role="alert" className="text-destructive mt-4 text-base leading-7 empty:hidden">
          {error}
        </p>
        {canGoBack(view) ? (
          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground mx-auto mt-4 h-11 px-5 text-base!"
            disabled={busy}
            onClick={() => void act("back")}
          >
            Back
          </Button>
        ) : null}
      </main>
      <footer className={styles.foot}>
        {question || view.step === "contact" ? (
          <p>AI helps word these questions. Please leave out names and account numbers.</p>
        ) : null}
        <Dialog>
          <DialogTrigger>How it works</DialogTrigger>
          <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-xl">
            <DialogTitle className="font-heading text-2xl font-bold">How it works</DialogTitle>
            {details}
          </DialogContent>
        </Dialog>
        <Link href="/privacy#first-win">Privacy</Link>
        <PrivacyChoicesButton />
      </footer>
    </div>
  );
}

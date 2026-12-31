"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
} from "react";

import styles from "@/components/sections/first-win/first-win.module.css";
import type { StepProps } from "@/components/sections/first-win/parts";
import { Button } from "@/components/ui/button";
import { MAX_ANSWER_LENGTH } from "@/lib/first-win/interview";
import { cn } from "@/lib/utils";

const WORDS_SHOWN = 32;

/** Their own words, read back while the next question is chosen. */
function Reading({ text }: { text: string }): ReactElement {
  const words = text.trim().split(/\s+/);
  return (
    <div role="status">
      <p className={styles.reading} aria-hidden="true">
        {words.slice(0, WORDS_SHOWN).map((word, index) => (
          <span key={index} style={{ "--word": index } as CSSProperties}>
            {word}{" "}
          </span>
        ))}
        {words.length > WORDS_SHOWN ? "…" : null}
      </p>
      <p className={styles.hint}>Reading your answer.</p>
    </div>
  );
}

/** One question and one place to answer. Remounted for each question, so nothing carries over. */
export function QuestionStep({ view, busy, act }: StepProps): ReactElement | null {
  const question = view.question;
  const [text, setText] = useState(question?.draft ?? "");
  const [picked, setPicked] = useState(question?.draft ?? "");
  const [reading, setReading] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const isFirst = view.turn === 1;

  // On a computer they can type straight away. On a phone this would throw the keyboard up.
  useEffect(() => {
    if (isFirst && window.matchMedia("(pointer: fine)").matches) {
      box.current?.focus({ preventScroll: true });
    }
  }, [isFirst]);

  if (!question) return null;

  const send = async () => {
    if (busy || text.trim().length < 2) return;
    setReading(true);
    const reply = await act("answer", { answer: text, turn: view.turn });
    setReading(false);
    if (!reply.ok) requestAnimationFrame(() => box.current?.focus());
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // Enter sends, like any chat. Shift and Enter starts a new line.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void send();
  };

  if (reading) return <Reading text={text} />;

  return (
    <>
      <h1
        id="fw-question"
        data-step-title
        data-long={question.title.length > 62}
        tabIndex={-1}
        className="outline-none"
      >
        {question.title}
      </h1>
      {question.help ? (
        <p id="fw-help" className={styles.hint}>
          {question.help}
        </p>
      ) : null}
      {question.options ? (
        <ul className={cn(styles.answer, "max-w-md! space-y-2.5")}>
          {question.options.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setPicked(option.value);
                  void act("answer", { answer: option.value, turn: view.turn });
                }}
                className={cn(
                  "bg-card text-foreground border-input hover:bg-muted focus-visible:ring-ring min-h-13 w-full rounded-lg border px-5 py-3 text-lg transition-colors focus-visible:ring-2 focus-visible:outline-none motion-reduce:transition-none",
                  picked === option.value && "border-foreground bg-muted",
                )}
              >
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <form onSubmit={submit} className={styles.answer}>
          <textarea
            ref={box}
            data-answer
            aria-labelledby="fw-question"
            aria-describedby={question.help ? "fw-help" : undefined}
            rows={2}
            maxLength={MAX_ANSWER_LENGTH}
            placeholder={question.example}
            enterKeyHint="send"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            className={styles.box}
          />
          {text.length > MAX_ANSWER_LENGTH - 200 ? (
            <p className="text-muted-foreground mt-2 text-sm">
              {MAX_ANSWER_LENGTH - text.length} characters left
            </p>
          ) : null}
          <Button
            type="submit"
            size="lg"
            className="mt-4 h-13 min-w-44 rounded-lg! text-lg!"
            disabled={busy || text.trim().length < 2}
          >
            Next
          </Button>
        </form>
      )}
    </>
  );
}

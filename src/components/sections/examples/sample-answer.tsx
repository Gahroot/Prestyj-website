"use client";

import { useState, type ReactElement } from "react";

import type { SampleExample } from "@/lib/examples";
import { cn } from "@/lib/utils";

import styles from "./examples.module.css";

/** A complete sample: short answer, governing rule, dated sources, what's unsure, who acts next. */
export function SampleAnswer({ example }: { example: SampleExample }): ReactElement {
  const [hasAccess, setHasAccess] = useState(true);
  const { withheld } = example;
  const hidden = withheld && !hasAccess ? withheld : null;
  const deciding = example.sources.find((source) => source.passages.some((p) => p.decides));

  return (
    <article className={styles.sample} aria-label={`Sample answer: ${example.question}`}>
      <p className={styles.bar}>
        <span>{example.setting}</span>
        <span>Made-up example. Not client work.</span>
      </p>
      {withheld ? (
        <div className={styles.roles} role="group" aria-label="Who is asking">
          <span>Simulation. View as:</span>
          <button type="button" aria-pressed={hasAccess} onClick={() => setHasAccess(true)}>
            {withheld.allowedRole}
          </button>
          <button type="button" aria-pressed={!hasAccess} onClick={() => setHasAccess(false)}>
            {withheld.otherRole}
          </button>
        </div>
      ) : null}
      <div aria-live={withheld ? "polite" : undefined}>
        <div className={styles.answer}>
          <div>
            <h3 className={styles.question}>{example.question}</h3>
            <p className={styles.verdict}>{hidden ? hidden.verdict : example.verdict}</p>
            <p className={styles.reason}>{hidden ? hidden.answer : example.answer}</p>
            {!hidden && deciding ? (
              <a href={`#${example.slug}-${deciding.id}`} className="editorial-text-link mt-3">
                Read the sentence that decides it
              </a>
            ) : null}
          </div>
          <div className={styles.fact}>
            <h3>{hidden ? "What you can do" : "The rule"}</h3>
            <p>{hidden ? hidden.next : example.rule}</p>
          </div>
        </div>
        {hidden ? null : (
          <>
            <div className={styles.sources}>
              {example.sources.map((source) => (
                <section
                  key={source.id}
                  id={`${example.slug}-${source.id}`}
                  tabIndex={-1}
                  className={cn(styles.source, source === deciding && styles.deciding)}
                  aria-label={source.title}
                >
                  <p className={styles.part}>{source.part}</p>
                  <h3>{source.title}</h3>
                  <p className={styles.meta}>
                    {source.location}
                    <br />
                    {source.date}
                  </p>
                  <blockquote>
                    {source.passages.map((passage) =>
                      passage.decides ? (
                        <mark key={passage.text}>{passage.text}</mark>
                      ) : (
                        <span key={passage.text}>{passage.text}</span>
                      ),
                    )}
                  </blockquote>
                </section>
              ))}
            </div>
            <div className={styles.follow}>
              <div>
                <h3>What we can’t be sure of</h3>
                <p>{example.unsure}</p>
              </div>
              <div>
                <h3>Next: {example.next.owner}</h3>
                <p>{example.next.action}</p>
              </div>
            </div>
          </>
        )}
      </div>
    </article>
  );
}

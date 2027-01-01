"use client";

import { useSyncExternalStore, type ReactElement } from "react";

import { manualJobs } from "@/lib/manual-work";
import { cn } from "@/lib/utils";

import styles from "./home.module.css";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function showJob(id: string): void {
  window.history.replaceState(window.history.state, "", `#${id}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/** The URL hash picks the job, so hero links and links a partner shares open the right one. */
export function ManualWork(): ReactElement {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => "",
  );
  const selected = manualJobs.find((job) => job.id === hash) ?? manualJobs[0];

  return (
    <section className="editorial-section" aria-labelledby="manual-work-title">
      <div className="editorial-rail">
        <div className="editorial-intro">
          <h2 id="manual-work-title" className="editorial-title">
            Pick the one you dealt with this week.
          </h2>
          <p className="editorial-lead">
            See what it takes by hand, what Prestyj takes over, and what’s left for your team to
            decide. The firms and figures are made up.
          </p>
        </div>
        {/* Link targets sit above the list, so arriving shows the choice and the whole comparison. */}
        {manualJobs.map((job) => (
          <span key={job.id} id={job.id} className="block scroll-mt-6" />
        ))}
        <div className={styles.jobs}>
          <div className={styles.jobList} role="group" aria-label="Choose an everyday problem">
            {manualJobs.map((job) => (
              <button
                key={job.id}
                type="button"
                aria-pressed={job === selected}
                aria-controls={`${job.id}-panel`}
                onClick={() => showJob(job.id)}
              >
                <strong>{job.said}</strong>
              </button>
            ))}
          </div>
          {manualJobs.map((job) => (
            <article
              key={job.id}
              id={`${job.id}-panel`}
              className={styles.jobPanel}
              aria-label={job.label}
              hidden={job !== selected}
            >
              <div className={styles.jobCompare}>
                <div className={cn(styles.jobColumn, styles.byHand)}>
                  <p className={styles.owner}>{job.setting}</p>
                  <h3 className="text-xl font-extrabold tracking-tight">By hand</h3>
                  <ol className="mt-2">
                    {job.byHand.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
                <div className={styles.jobColumn}>
                  <p className={styles.owner}>Same job</p>
                  <h3 className="text-xl font-extrabold tracking-tight">With Prestyj</h3>
                  <ol className="mt-2">
                    {job.withPrestyj.map(({ owner, step }) => (
                      <li key={step} className={cn(owner === "Your team" && styles.person)}>
                        <span className={styles.owner}>{owner}</span>
                        {step}
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
              <div className={styles.result}>
                <h3 className="text-xl font-extrabold tracking-tight">{job.result.title}</h3>
                <dl>
                  {job.result.rows.map((row) => (
                    <div key={row.label} className={cn(row.flag && styles.flag)}>
                      <dt>{row.label}</dt>
                      <dd>{row.value}</dd>
                    </div>
                  ))}
                </dl>
                <p>{job.result.decision}</p>
                <p className={styles.relief}>{job.relief}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

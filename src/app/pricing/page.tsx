import type { Metadata } from "next";

import { pageMetadata } from "@/components/seo/page-metadata";
import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import type { ReactElement } from "react";

import { ClosingCall } from "@/components/sections/closing-call";
import { EditorialShell } from "@/components/layout/editorial-shell";
import { EditorialPageHeader } from "@/components/layout/editorial-page-header";
import { Button } from "@/components/ui/button";
import { ctaDataProps } from "@/lib/attribution/cta";
import styles from "@/components/sections/institutional/workflow-pages.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Pricing: How We Scope the Work",
  description:
    "Prestyj prices the job, not the number of users. Start with one thing your team does by hand, compare the result with today, then decide what comes next.",
  path: "/pricing",
});

const phases = [
  {
    number: "01",
    title: "Scope the work",
    body: "Agree on the job, the systems it touches, who checks it and what goes wrong today.",
  },
  {
    number: "02",
    title: "Try it next to your team",
    body: "Run it on representative records and go through every difference from your current process.",
  },
  {
    number: "03",
    title: "Run it, then add to it",
    body: "We run and maintain it, and watch the exceptions. More work gets added only once the first job holds up.",
  },
] as const;

const scopeFactors = [
  { label: "Source systems", detail: "Number and quality of source systems" },
  { label: "Volume", detail: "How often the job runs and how much goes through it" },
  { label: "Business logic", detail: "How many rules and exceptions it has to follow" },
  { label: "Controls", detail: "Security, access and record-keeping you need" },
  { label: "Integrations", detail: "Other software it connects to, and who approves what" },
] as const;

export default function PricingPage(): ReactElement {
  return (
    <EditorialShell>
      <main id="main-content" className="editorial-inner pb-0!">
        <section className={styles.hero}>
          <div className="editorial-rail">
            <p className={`${styles.context} min-h-11`}>Engagements</p>
            <div className={styles.heroGrid}>
              <div className={styles.intro}>
                <EditorialPageHeader title="Pay for the work, not the number of users.">
                  <p>
                    The price depends on the job we take on, the systems involved, the checks you
                    need and how much runs through it. We give you the number after we’ve seen the
                    work.
                  </p>
                </EditorialPageHeader>
                <div className="editorial-actions">
                  <Button asChild>
                    <Link href="/book-demo" {...ctaDataProps("pricing-hero")}>
                      Bring us a question
                    </Link>
                  </Button>
                  <a href="#engagement-process" className="editorial-text-link">
                    The process <ArrowRight size={15} aria-hidden="true" />
                  </a>
                </div>
              </div>
              <section className={styles.paper} aria-labelledby="brief-title">
                <div className={styles.paperHeader}>
                  <h2 id="brief-title">Your first job</h2>
                  <FileText size={18} strokeWidth={1.5} aria-hidden="true" />
                </div>
                <div className={styles.paperBody}>
                  <h3 className={styles.paperTitle}>You don’t need a spec.</h3>
                  <dl className="text-sm">
                    {[
                      { label: "The process", value: "One thing your team repeats" },
                      { label: "The sources", value: "The systems your team uses" },
                      { label: "The output", value: "An example of the finished result" },
                      { label: "The owner", value: "The person who reviews it" },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="flex flex-wrap justify-between gap-x-5 gap-y-1 border-t py-3.5"
                      >
                        <dt className="text-muted-foreground">{item.label}</dt>
                        <dd>{item.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <div className={styles.review}>
                  <p className="mt-0!">Most first proofs fit inside one quarter.</p>
                </div>
              </section>
            </div>
          </div>
        </section>

        <section id="engagement-process" aria-labelledby="phases-title" className={styles.section}>
          <div className={`editorial-rail ${styles.sectionGrid}`}>
            <div>
              <h2 id="phases-title" className={styles.sectionHeading}>
                One job first. Then the next.
              </h2>
              <p className={styles.sectionIntro}>You see it work before it takes on more.</p>
            </div>
            <ol>
              {phases.map((phase) => (
                <li
                  key={phase.number}
                  className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-5 border-b py-7 first:pt-0"
                >
                  <span
                    aria-hidden="true"
                    className="text-muted-foreground pt-1 text-xs tabular-nums"
                  >
                    {phase.number}
                  </span>
                  <div>
                    <h3 className="text-2xl">{phase.title}</h3>
                    <p className="text-muted-foreground mt-3 text-sm leading-7">{phase.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="scope-title" className={`${styles.section} bg-muted/40`}>
          <div className={`editorial-rail ${styles.sectionGrid}`}>
            <div>
              <h2 id="scope-title" className={styles.sectionHeading}>
                What affects the price.
              </h2>
              <p className={styles.sectionIntro}>It follows your work, not a software tier.</p>
            </div>
            <dl>
              {scopeFactors.map((factor) => (
                <div key={factor.label} className={styles.scopeRow}>
                  <dt className="font-medium">{factor.label}</dt>
                  <dd>{factor.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section aria-labelledby="fit-title" className={styles.section}>
          <div className={`editorial-rail ${styles.sectionGrid}`}>
            <h2 id="fit-title" className={styles.sectionHeading}>
              What we don’t sell.
            </h2>
            <p className="text-muted-foreground text-base leading-8">
              No generic software plan, no per-person training program, and no promise that AI
              belongs in everything. If a job changes too much to pin down, or isn’t worth the cost,
              we’ll say so.
            </p>
          </div>
        </section>

        <ClosingCall
          title="Tell us about the job. We’ll tell you what it takes."
          ctaId="page-end:pricing"
        />
      </main>
    </EditorialShell>
  );
}

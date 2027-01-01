import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import type { ReactElement } from "react";

import { EditorialShell } from "@/components/layout/editorial-shell";
import { ClosingCall } from "@/components/sections/closing-call";
import { SampleAnswer } from "@/components/sections/examples/sample-answer";
import { Hero } from "@/components/sections/home/hero";
import styles from "@/components/sections/home/home.module.css";
import { ManualWork } from "@/components/sections/home/manual-work";
import { ProofRecords } from "@/components/sections/institutional/proof-records";
import { FAQJsonLd, ServiceJsonLd } from "@/components/seo/json-ld";
import { examples } from "@/lib/examples";
import { homepageFaqs } from "@/lib/homepage-faq-data";
import { audienceLinks } from "@/lib/nav-data";

const title = "Prestyj | Custom Software That Takes Manual Work Off Your Team";
const description =
  "Custom software for firms trusted with other people’s money, property or private information. Less chasing, checking and retyping, by your own rules.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "https://prestyj.com" },
  openGraph: { title, description, type: "website", url: "https://prestyj.com" },
  twitter: { card: "summary_large_image", title, description },
};

const rules = [
  [
    "Your systems stay",
    "Your accounting, documents and client records stay where they are. Before we build, you tell us which one is right when they disagree.",
  ],
  [
    "Your rules decide",
    "We set it up around who may see what, which exceptions count and when a person has to check. Access follows the permissions you give us.",
  ],
  [
    "Your people approve",
    "Each exception goes to someone you name. Nothing goes to a client, investor or tenant until the right person says yes.",
  ],
] as const;

const first = [
  ["Bring one question", "Something your team answers by hand, again and again."],
  [
    "Compare it with today",
    "We run it next to your current process and go through every difference.",
  ],
  [
    "Keep it if it earns it",
    "We run and maintain what we build. You decide what it takes on next.",
  ],
] as const;

export default function Home(): ReactElement {
  const sample = examples[0];
  return (
    <>
      <ServiceJsonLd />
      <FAQJsonLd faqs={homepageFaqs} />
      <EditorialShell>
        <main id="main-content">
          <Hero />
          <ManualWork />

          <section
            id="sample-answer"
            className="editorial-section"
            aria-labelledby="sample-answer-title"
          >
            <div className="editorial-rail">
              <div className="editorial-intro">
                <h2 id="sample-answer-title" className="editorial-title">
                  Get the answer, and the sentence that proves it.
                </h2>
                <p className="editorial-lead">
                  The lease says one thing. The amendment says another. Here’s how an answer should
                  look when it matters.
                </p>
              </div>
              {sample ? <SampleAnswer example={sample} /> : null}
              <Link href="/examples" className="editorial-text-link mt-6">
                See the other sample answers <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </section>

          <section className="editorial-section" aria-labelledby="rules-title">
            <div className="editorial-rail">
              <div className="editorial-intro">
                <h2 id="rules-title" className="editorial-title">
                  You stay in charge.
                </h2>
              </div>
              <div className={styles.rules}>
                {rules.map(([term, detail]) => (
                  <div key={term}>
                    <h3>{term}</h3>
                    <p>{detail}</p>
                  </div>
                ))}
              </div>
              <h2 className="mt-16 mb-6 text-2xl font-extrabold tracking-tight sm:text-3xl">
                How it starts
              </h2>
              <ol className={styles.rules}>
                {first.map(([term, detail]) => (
                  <li key={term}>
                    <h3>{term}</h3>
                    <p>{detail}</p>
                  </li>
                ))}
              </ol>
              <Link href="/platform" className="editorial-text-link mt-4">
                How it works in detail <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </section>

          <section className="editorial-section" aria-labelledby="audiences-title">
            <div className="editorial-rail">
              <div className="editorial-intro">
                <h2 id="audiences-title" className="editorial-title">
                  For people who can’t afford to get it wrong.
                </h2>
              </div>
              <ul className="border-foreground border-t-2">
                {audienceLinks.map((audience) => (
                  <li key={audience.href}>
                    <Link href={audience.href} className={styles.rowLink}>
                      <strong>{audience.label}</strong>
                      <span>{audience.description}</span>
                      <ArrowRight size={22} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground mt-6 leading-7">
                In another line of work? We also build{" "}
                <Link href="/custom-ai-agents" className="text-foreground underline">
                  custom AI agents
                </Link>
                ,{" "}
                <Link href="/custom-software-development" className="text-foreground underline">
                  custom software
                </Link>{" "}
                and{" "}
                <Link href="/connectors" className="text-foreground underline">
                  connectors for Claude and ChatGPT
                </Link>
                .
              </p>
            </div>
          </section>

          <ProofRecords compact />

          <section className="editorial-section" aria-labelledby="faq-title">
            <div className={`editorial-rail ${styles.twoUp}`}>
              <h2 id="faq-title" className="editorial-title mb-8">
                Fair questions.
              </h2>
              <div className={styles.faq}>
                {homepageFaqs.map((faq) => (
                  <details key={faq.question}>
                    <summary>
                      {faq.question}
                      <Plus size={20} aria-hidden="true" />
                    </summary>
                    <p>{faq.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          <ClosingCall title="What does your team still do by hand?" ctaId="page-end:home" />
        </main>
      </EditorialShell>
    </>
  );
}

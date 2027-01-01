import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";

import { ClosingCall } from "@/components/sections/closing-call";
import { EditorialShell } from "@/components/layout/editorial-shell";
import { EditorialPageHeader } from "@/components/layout/editorial-page-header";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { SafeJsonLd } from "@/components/seo/safe-json-ld";
import { ControlledWork } from "@/components/sections/institutional/controlled-work";
import { ProofRecords } from "@/components/sections/institutional/proof-records";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "How Prestyj Builds and Runs Custom Software",
  description:
    "How Prestyj takes manual work off your team: your systems stay, your rules decide, sources are shown and a named person approves what goes out.",
  alternates: { canonical: `${siteConfig.url}/platform` },
  openGraph: {
    type: "website",
    url: `${siteConfig.url}/platform`,
    title: "How Prestyj Builds and Runs Custom Software",
    description: "Your systems stay, your rules decide, and a named person approves what goes out.",
    images: [siteConfig.ogImage],
  },
  twitter: {
    card: "summary_large_image",
    title: "How Prestyj Builds and Runs Custom Software",
    description: "Your systems stay, your rules decide, and a named person approves what goes out.",
    images: [siteConfig.ogImage],
  },
};

const controls = [
  [
    "Which record is right",
    "You tell us which system or document wins when two disagree. If nothing says, a person decides.",
  ],
  [
    "Who can see what",
    "Access is limited by role, client or fund, and checked where the data is read, not just hidden on screen.",
  ],
  [
    "Who handles exceptions",
    "Each kind of problem goes to a person you name, with the evidence attached.",
  ],
  [
    "When a person must check",
    "You choose what needs approval. Anything that leaves the firm has a named person behind it.",
  ],
  ["What gets written down", "What changed, who approved it and what it was based on."],
  [
    "Who looks after it",
    "We run and maintain what we build. Your records and your decisions stay yours.",
  ],
] as const;

export default function PlatformPage() {
  return (
    <>
      <SafeJsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: "Prestyj custom software and AI agents",
          description: metadata.description,
          url: `${siteConfig.url}/platform`,
          provider: { "@id": siteConfig.organizationId },
        }}
      />
      <BreadcrumbJsonLd
        items={[
          { name: "Home", url: siteConfig.url },
          { name: "Platform", url: `${siteConfig.url}/platform` },
        ]}
      />
      <EditorialShell>
        <main id="main-content" className="editorial-inner pb-0!">
          <section className="border-b">
            <div className="editorial-rail">
              <EditorialPageHeader title="We take on the work. You keep control.">
                <p>
                  Prestyj builds and runs custom software, including AI agents, for firms trusted
                  with other people’s money, property or private information. It reads the records
                  you already keep, does one job your team repeats, and hands the result to a person
                  to approve.
                </p>
                <p>
                  In real estate and comparing approaches? Read our guides to{" "}
                  <Link href="/blog/custom-ai-agents-real-estate" className="underline">
                    custom AI agents for real estate
                  </Link>{" "}
                  and{" "}
                  <Link href="/blog/ai-operating-systems-real-estate" className="underline">
                    AI operating systems for real estate firms
                  </Link>
                  .
                </p>
              </EditorialPageHeader>
            </div>
          </section>

          <ControlledWork />

          <section aria-labelledby="controls-title" className="border-b py-12 sm:py-16">
            <div className="editorial-rail grid gap-10 lg:grid-cols-[0.65fr_1.35fr]">
              <div>
                <h2 id="controls-title" className="font-heading text-3xl font-bold tracking-tight">
                  What we settle before we build
                </h2>
              </div>
              <dl className="border-t">
                {controls.map(([term, detail]) => (
                  <div key={term} className="grid gap-4 border-b py-6 sm:grid-cols-[10rem_1fr]">
                    <dt className="font-semibold">{term}</dt>
                    <dd className="text-muted-foreground leading-7">{detail}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <section aria-labelledby="deployment-title" className="border-b py-12 sm:py-16">
            <div className="editorial-rail">
              <h2 id="deployment-title" className="font-heading text-3xl font-bold tracking-tight">
                How you find out if it works
              </h2>
              <ul className="bg-border mt-10 grid gap-px border md:grid-cols-3">
                {[
                  "We try it on examples where you already know the right answer.",
                  "We run it next to your current process and go through every difference.",
                  "It takes on more only after you trust the first job.",
                ].map((item) => (
                  <li key={item} className="bg-background flex gap-3 p-6">
                    <Check aria-hidden="true" className="text-primary mt-1 h-4 w-4 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <ProofRecords compact />

          <ClosingCall title="What should we start with?" ctaId="page-end:platform" />
        </main>
      </EditorialShell>
    </>
  );
}

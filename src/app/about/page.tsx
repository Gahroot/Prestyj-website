import type { Metadata } from "next";

import { pageMetadata } from "@/components/seo/page-metadata";

import { ClosingCall } from "@/components/sections/closing-call";
import { EditorialShell } from "@/components/layout/editorial-shell";
import { EditorialPageHeader } from "@/components/layout/editorial-page-header";

export const metadata: Metadata = pageMetadata({
  title: "About Prestyj and Nolan Grout",
  description:
    "Prestyj builds and runs custom software and AI agents for firms trusted with other people's money, property or private information. Led by Nolan Grout.",
  path: "/about",
});

const work = [
  [
    "Fund operations",
    "Fund values in several currencies, performance reports and investor portals.",
  ],
  [
    "Sensitive investigations",
    "Each client’s records kept apart, evidence attached and approval before release.",
  ],
  ["Checking deals", "Identity checks, conclusions with their sources and signed results."],
  [
    "Phone and text inquiries",
    "Live agents that answer, qualify, book and pass the call to your team.",
  ],
  ["Marketing work", "Creative and publishing across platforms, held until someone approves."],
] as const;

export default function AboutPage() {
  return (
    <EditorialShell>
      <main id="main-content" className="editorial-inner pb-0!">
        <section className="border-b">
          <div className="editorial-rail">
            <EditorialPageHeader title="Good firms shouldn’t run on copy and paste.">
              <p>
                Prestyj is led by Nolan Grout. We build and run software that takes work off people,
                for firms where a wrong answer, or the right answer sent to the wrong person, has
                consequences. We don’t hand you one more thing to look after.
              </p>
            </EditorialPageHeader>
          </div>
        </section>

        <section aria-labelledby="work-title" className="border-b py-12 sm:py-16">
          <div className="editorial-rail grid gap-10 lg:grid-cols-[0.6fr_1.4fr]">
            <div>
              <h2 id="work-title" className="font-heading text-3xl font-bold tracking-tight">
                Where this comes from
              </h2>
              <p className="text-muted-foreground mt-5 leading-7">
                We’ve built systems for each of these. Real estate is where much of the work
                started.
              </p>
            </div>
            <dl className="border-t">
              {work.map(([term, detail]) => (
                <div key={term} className="grid gap-4 border-b py-6 sm:grid-cols-[11rem_1fr]">
                  <dt className="font-semibold">{term}</dt>
                  <dd className="text-muted-foreground leading-7">{detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="border-b py-12 sm:py-16">
          <div className="editorial-rail editorial-split">
            <div>
              <h2 className="font-heading text-3xl font-bold tracking-tight">What we believe</h2>
              <p className="text-muted-foreground mt-5 leading-7">
                Start with one job. Know which record is right. Show the exceptions instead of
                hiding them. Put one person in charge of what goes out.
              </p>
            </div>
            <div>
              <h2 className="font-heading text-3xl font-bold tracking-tight">What we refuse</h2>
              <p className="text-muted-foreground mt-5 leading-7">
                We won’t hide a conflict between two records, make up proof, sell you a generic
                chatbot or ask you to replace a system that works before the new one has earned it.
              </p>
            </div>
          </div>
        </section>

        <ClosingCall title="Show us what your firm still carries by hand." ctaId="page-end:about" />
      </main>
    </EditorialShell>
  );
}

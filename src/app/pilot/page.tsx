import type { Metadata } from "next";
import { Check } from "lucide-react";

import { ClosingCall } from "@/components/sections/closing-call";
import { EditorialShell } from "@/components/layout/editorial-shell";
import { EditorialPageHeader } from "@/components/layout/editorial-page-header";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Proof-of-work pilot",
  description:
    "Try Prestyj on one job your team repeats. Run it on representative records, compare it with how you work today, then decide.",
  alternates: { canonical: `${siteConfig.url}/pilot` },
};

export default function PilotPage() {
  return (
    <EditorialShell>
      <main id="main-content" className="editorial-inner pb-0!">
        <section className="border-b">
          <div className="editorial-rail">
            <EditorialPageHeader title="Try it on one job first.">
              <p>
                A pilot takes one job your team repeats, runs it on real examples and compares the
                result with how you do it today. Then you decide.
              </p>
            </EditorialPageHeader>
          </div>
        </section>

        <section className="border-b py-12 sm:py-16">
          <div className="editorial-rail editorial-split">
            <div>
              <h2 className="font-heading text-3xl font-bold">A good pilot has</h2>
              <ul className="mt-8 space-y-4">
                {[
                  "A job your team repeats, that costs real time and can be checked",
                  "Example records where you already know the right answer",
                  "A person who’s responsible for the result today",
                  "Clear rules for exceptions and approvals",
                  "A result you can compare with how it’s done now",
                ].map((item) => (
                  <li key={item} className="flex gap-3">
                    <Check aria-hidden="true" className="text-primary mt-1 h-4 w-4 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="border-l pl-6">
              <h2 className="font-heading text-3xl font-bold">It does not require</h2>
              <p className="text-muted-foreground mt-6 leading-7">
                New software for everyone, a company-wide license, invented savings or going live
                before you trust the result. Scope and price come after we’ve seen the work.
              </p>
            </div>
          </div>
        </section>

        <section className="editorial-rail py-12 sm:py-16" aria-labelledby="pilot-sequence">
          <h2 id="pilot-sequence" className="text-3xl">
            How a pilot runs
          </h2>
          <ol className="editorial-rows mt-8">
            {[
              [
                "01",
                "Define",
                "Agree on the job, the records, who reviews it and what counts as good enough.",
              ],
              [
                "02",
                "Compare",
                "Run it next to your current process. Every difference goes to the reviewer.",
              ],
              ["03", "Decide", "Look at the results together. Keep it, change it or stop."],
            ].map(([number, title, detail]) => (
              <li key={number} className="grid gap-4 sm:grid-cols-[3rem_0.5fr_1fr]">
                <span className="text-muted-foreground text-sm">{number}</span>
                <h3 className="text-xl">{title}</h3>
                <p className="text-muted-foreground leading-7">{detail}</p>
              </li>
            ))}
          </ol>
        </section>
        <ClosingCall title="Bring one thing your team rebuilt this month." ctaId="page-end:pilot" />
      </main>
    </EditorialShell>
  );
}

import type { Metadata } from "next";
import type { ReactElement } from "react";

import { EditorialPageHeader } from "@/components/layout/editorial-page-header";
import { EditorialShell } from "@/components/layout/editorial-shell";
import { ClosingCall } from "@/components/sections/closing-call";
import { ExampleList } from "@/components/sections/examples/example-list";
import { SampleAnswer } from "@/components/sections/examples/sample-answer";
import { WorkSampleViewer } from "@/components/sections/institutional/work-sample-viewer";
import { pageMetadata } from "@/components/seo/page-metadata";
import { getExample } from "@/lib/examples";

export const metadata: Metadata = pageMetadata({
  title: "Sample Answers With Sources",
  description:
    "Read complete sample answers for property, family office, investment and client work. Each shows the short answer, the rule behind it and the source.",
  path: "/examples",
});

export default function ExamplesPage(): ReactElement {
  const restricted = getExample("statement-to-adviser");
  return (
    <EditorialShell>
      <main id="main-content">
        <div className="editorial-rail">
          <EditorialPageHeader title="Hard questions. Answers you can check.">
            <p>
              Open any of these. You’ll see the answer, the rule that changed it and the exact
              sentence it came from. The firms, people and documents are made up.
            </p>
          </EditorialPageHeader>
          <ExampleList />
        </div>

        <section className="editorial-section mt-16 border-t" aria-labelledby="access-title">
          <div className="editorial-rail">
            <div className="editorial-intro">
              <h2 id="access-title" className="editorial-title">
                Same question. Two people. Not the same view.
              </h2>
              <p className="editorial-lead">
                Switch between them. Someone without access still learns what to do next, and
                nothing about the family. This simulation shows the idea. Real access rules are set
                up and tested with your firm.
              </p>
            </div>
            {restricted ? <SampleAnswer example={restricted} /> : null}
          </div>
        </section>

        <section className="editorial-section" aria-labelledby="real-estate-title">
          <div className="editorial-rail">
            <div className="editorial-intro">
              <h2 id="real-estate-title" className="editorial-title">
                From real estate teams’ daily work.
              </h2>
              <p className="editorial-lead">
                Three longer samples: checking a deal, reporting to investors and handling a
                brokerage inquiry. Click a source to see where a figure came from.
              </p>
            </div>
            <WorkSampleViewer />
          </div>
        </section>

        <ClosingCall title="Got one of your own?" ctaId="page-end:examples" />
      </main>
    </EditorialShell>
  );
}

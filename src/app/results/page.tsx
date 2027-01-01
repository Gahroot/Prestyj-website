import type { Metadata } from "next";

import { pageMetadata } from "@/components/seo/page-metadata";

import { ClosingCall } from "@/components/sections/closing-call";
import { EditorialShell } from "@/components/layout/editorial-shell";
import { EditorialPageHeader } from "@/components/layout/editorial-page-header";
import { ProofRecords } from "@/components/sections/institutional/proof-records";

export const metadata: Metadata = pageMetadata({
  title: "Our Work: Custom Software and AI Agents",
  description:
    "Systems Prestyj has built for fund operations, sensitive investigations, phone and text inquiries and marketing teams. Client names removed, status shown.",
  path: "/results",
});

export default function ResultsPage() {
  return (
    <EditorialShell>
      <main id="main-content" className="editorial-inner pb-0!">
        <div className="editorial-rail">
          <EditorialPageHeader title="Work we’ve built, and what’s running today." />
        </div>
        <ProofRecords />
        <ClosingCall title="Wondering if yours is similar?" ctaId="page-end:results" />
      </main>
    </EditorialShell>
  );
}

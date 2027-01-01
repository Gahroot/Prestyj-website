import type { Metadata } from "next";
import type { ReactElement } from "react";

import { BookDemoClient } from "@/components/booking/book-demo-client";
import { EditorialShell } from "@/components/layout/editorial-shell";
import { SafeJsonLd } from "@/components/seo/safe-json-ld";
import { getBookableService } from "@/lib/attribution/services";
import { getCapability } from "@/lib/institutional/capabilities";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Bring Us a Question",
  description:
    "Tell Prestyj what your team still does by hand and pick a time to talk. For real estate, family office and client work, custom AI agents, connectors and software.",
  alternates: { canonical: `${siteConfig.url}/book-demo` },
};

type BookDemoPageProps = {
  searchParams: Promise<{ workflow?: string | string[]; service?: string | string[] }>;
};

export default async function BookDemoPage({
  searchParams,
}: BookDemoPageProps): Promise<ReactElement> {
  const { workflow: rawWorkflow, service: rawService } = await searchParams;
  const service = getBookableService(typeof rawService === "string" ? rawService : "");
  const capability = service
    ? null
    : getCapability(typeof rawWorkflow === "string" ? rawWorkflow : "");
  return (
    <>
      <SafeJsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: "Prestyj scoping call",
          description: metadata.description,
          provider: { "@id": siteConfig.organizationId },
          serviceType: "AI agent, connector, and custom AI build consultation",
        }}
      />
      <EditorialShell>
        <main id="main-content" className="editorial-booking">
          <div className="editorial-rail">
            <div className="editorial-booking-intro">
              <p className="editorial-eyebrow">
                {service ? `Book a call: ${service.label}` : "Book a call"}
              </p>
              <h1 className="editorial-title">Bring us a question.</h1>
              {service?.lane === "connectors" ? (
                <p>
                  Tell us which tools and data your team wants Claude or ChatGPT to reach. We’ll
                  scope the connector, how access is controlled, and who maintains it.
                </p>
              ) : service ? (
                <p>
                  Bring the process you want an AI to run. We’ll scope what it should do, the
                  systems it needs, and the smallest build that proves it is worth it.
                </p>
              ) : capability ? (
                <p>
                  Let’s talk about {capability.navLabel.toLowerCase()}. Tell us how it’s done today,
                  who checks it and where it gets stuck.
                </p>
              ) : (
                <p>
                  What does your team keep doing by hand? Tell us in plain words. We’ll talk through
                  how it works today and whether we can take it on.
                </p>
              )}
            </div>
            <BookDemoClient workflow={capability?.slug ?? ""} service={service?.slug ?? ""} />
          </div>
        </main>
      </EditorialShell>
    </>
  );
}

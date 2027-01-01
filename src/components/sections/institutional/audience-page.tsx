import Link from "next/link";
import type { ReactElement } from "react";
import { ArrowRight, Check } from "lucide-react";

import { ClosingCall } from "@/components/sections/closing-call";
import { SampleAnswer } from "@/components/sections/examples/sample-answer";
import { EditorialShell } from "@/components/layout/editorial-shell";
import { EditorialPageHeader } from "@/components/layout/editorial-page-header";
import { Button } from "@/components/ui/button";
import { ctaDataProps } from "@/lib/attribution/cta";
import { getExample } from "@/lib/examples";
import type { Audience } from "@/lib/institutional/audiences";
import { getCapability } from "@/lib/institutional/capabilities";
import { primaryCta } from "@/lib/nav-data";

export function AudiencePage({ audience }: { audience: Audience }): ReactElement {
  const related = audience.capabilities.flatMap((slug) => {
    const capability = getCapability(slug);
    return capability ? [capability] : [];
  });

  const example = getExample(audience.exampleSlug);

  return (
    <EditorialShell>
      <main id="main-content" className="editorial-inner pb-0!">
        <section className="border-b">
          <div className="editorial-rail">
            <EditorialPageHeader title={audience.title}>
              <p>{audience.description}</p>
              <div className="editorial-actions">
                <Button asChild>
                  <Link href={primaryCta.href} {...ctaDataProps(`audience-hero:${audience.slug}`)}>
                    {primaryCta.label}
                  </Link>
                </Button>
                <a href="#example-title" className="editorial-text-link">
                  See a sample answer
                </a>
              </div>
            </EditorialPageHeader>
          </div>
        </section>

        <section aria-labelledby="recognized-title" className="border-b py-12 sm:py-16">
          <div className="editorial-rail grid gap-10 lg:grid-cols-[0.7fr_1.3fr]">
            <h2 id="recognized-title" className="font-heading text-3xl font-bold tracking-tight">
              This is probably familiar.
            </h2>
            <ul className="border-t">
              {audience.recognized.map((item) => (
                <li key={item} className="border-b py-5 text-lg leading-7">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="outcome-title" className="border-b py-12 sm:py-16">
          <div className="editorial-rail">
            <h2
              id="outcome-title"
              className="font-heading max-w-3xl text-3xl font-bold tracking-tight"
            >
              What that could look like instead
            </h2>
            <ul className="editorial-rows mt-8">
              {audience.outcomes.map((outcome) => (
                <li key={outcome} className="flex gap-4">
                  <Check aria-hidden="true" className="text-primary mt-1 h-4 w-4 shrink-0" />
                  <span className="text-lg">{outcome}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {example ? (
          <section aria-labelledby="example-title" className="border-b py-16 sm:py-24">
            <div className="editorial-rail">
              <h2 id="example-title" className="editorial-title mb-8">
                A question like one of yours.
              </h2>
              <SampleAnswer example={example} />
              <Link href="/examples" className="editorial-text-link mt-6">
                See the other sample answers <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </section>
        ) : null}

        <section aria-labelledby="capabilities-title" className="border-b py-12 sm:py-16">
          <div className="editorial-rail">
            <div className="grid gap-8 border-b pb-8 lg:grid-cols-2">
              <h2
                id="capabilities-title"
                className="font-heading text-3xl font-bold tracking-tight"
              >
                What we can take on
              </h2>
              <p className="text-muted-foreground leading-7">
                Where the answers usually live: {audience.systems.join(", ")}.
              </p>
            </div>
            <ul>
              {related.map((capability) => (
                <li key={capability.slug} className="border-b last:border-b-0">
                  <Link
                    href={`/capabilities/${capability.slug}`}
                    className="group hover:text-primary focus-visible:ring-ring grid gap-5 py-7 transition-colors focus-visible:ring-2 focus-visible:outline-none sm:grid-cols-[0.5fr_1fr_auto]"
                  >
                    <strong className="font-heading text-xl">{capability.navLabel}</strong>
                    <span className="text-muted-foreground">{capability.title}</span>
                    <ArrowRight aria-hidden="true" className="h-5 w-5" />
                  </Link>
                </li>
              ))}
              {(audience.builds ?? []).map((build) => (
                <li key={build.href} className="border-b last:border-b-0">
                  <Link
                    href={build.href}
                    className="group grid gap-5 py-7 hover:underline sm:grid-cols-[0.5fr_1fr_auto]"
                  >
                    <strong className="font-heading text-xl">{build.label}</strong>
                    <span className="text-muted-foreground">{build.description}</span>
                    <ArrowRight aria-hidden="true" className="h-5 w-5" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <ClosingCall title={audience.cta} ctaId={`page-end:audience:${audience.slug}`} />
      </main>
    </EditorialShell>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import type { ReactElement } from "react";

import { EditorialPageHeader } from "@/components/layout/editorial-page-header";
import { EditorialShell } from "@/components/layout/editorial-shell";
import { ClosingCall } from "@/components/sections/closing-call";
import { ExampleList } from "@/components/sections/examples/example-list";
import { SampleAnswer } from "@/components/sections/examples/sample-answer";
import { ShareLink } from "@/components/sections/examples/share-link";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { examplePath, exampleSlugs, getExample } from "@/lib/examples";
import { siteConfig } from "@/lib/site-config";

export const dynamicParams = false;

type ExamplePageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams(): { slug: string }[] {
  return exampleSlugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: ExamplePageProps): Promise<Metadata> {
  const example = getExample((await params).slug);
  if (!example) return { title: "Sample not found" };
  const url = `${siteConfig.url}${examplePath(example.slug)}`;
  const title = example.question;
  const description = `${example.verdict} ${example.answer} A made-up example with its sources.`;
  // The link preview comes from opengraph-image.tsx in this folder.
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "article" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ExamplePage({ params }: ExamplePageProps): Promise<ReactElement> {
  const example = getExample((await params).slug);
  if (!example) notFound();
  const url = `${siteConfig.url}${examplePath(example.slug)}`;

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: "Home", url: siteConfig.url },
          { name: "Sample answers", url: `${siteConfig.url}/examples` },
          { name: example.question, url },
        ]}
      />
      <EditorialShell>
        <main id="main-content">
          <div className="editorial-rail pb-16">
            <nav aria-label="Breadcrumb" className="pt-6">
              <Link href="/examples" className="editorial-text-link">
                All sample answers
              </Link>
            </nav>
            <div className="[&_.editorial-page-header]:pt-6">
              <EditorialPageHeader title={example.question} />
            </div>
            <SampleAnswer example={example} />
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
              <ShareLink url={url} />
              <Link href={example.audience.href} className="editorial-text-link">
                {example.audience.label} <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <section className="editorial-section border-t" aria-labelledby="more-title">
            <div className="editorial-rail">
              <h2 id="more-title" className="editorial-title mb-8">
                More questions like this.
              </h2>
              <ExampleList exclude={example.slug} />
            </div>
          </section>
          <ClosingCall
            title="Is there a question like this at your firm?"
            ctaId={`page-end:example:${example.slug}`}
          />
        </main>
      </EditorialShell>
    </>
  );
}

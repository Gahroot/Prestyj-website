import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { ClosingCall } from "@/components/sections/closing-call";
import { EditorialShell } from "@/components/layout/editorial-shell";
import { EditorialPageHeader } from "@/components/layout/editorial-page-header";
import { SafeJsonLd } from "@/components/seo/safe-json-ld";
import { researchArticles } from "@/lib/institutional/research";
import { sortNewestFirst } from "@/lib/institutional/article-order";
import { getArticleDates } from "@/lib/institutional/article-metadata";
import { blogSource } from "@/lib/source";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Institutional Real Estate AI Guides & Field Notes",
  description:
    "Field notes on AI agents for institutional real estate fund operations, diligence, investor reporting, portfolio intelligence, and brokerage operations.",
  alternates: { canonical: `${siteConfig.url}/blog` },
  openGraph: {
    type: "website",
    url: `${siteConfig.url}/blog`,
    title: "Institutional Real Estate AI Guides & Field Notes",
    description:
      "Practical guides to custom AI agents, AI operating systems, diligence, fund operations, and commercial brokerage workflows.",
    images: [siteConfig.ogImage],
  },
  twitter: {
    card: "summary_large_image",
    title: "Institutional Real Estate AI Guides & Field Notes",
    description:
      "Practical guides to custom AI agents, AI operating systems, diligence, fund operations, and commercial brokerage workflows.",
    images: [siteConfig.ogImage],
  },
};

const newestFirst = sortNewestFirst(
  researchArticles,
  (slug) => getArticleDates(blogSource.getPage([slug])?.data).published,
);

export default function BlogPage(): React.ReactElement {
  return (
    <>
      <SafeJsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Blog",
          name: "Prestyj field notes",
          description: metadata.description,
          url: `${siteConfig.url}/blog`,
          publisher: { "@id": siteConfig.organizationId },
          blogPost: researchArticles.map((article) => ({
            "@type": "BlogPosting",
            headline: article.title,
            description: article.description,
            url: `${siteConfig.url}/blog/${article.slug}`,
          })),
        }}
      />
      <EditorialShell>
        <main id="main-content" className="editorial-inner pb-0!">
          <section className="border-b">
            <div className="editorial-rail">
              <EditorialPageHeader title="How the work actually gets done.">
                <p>
                  Practical guides for real estate firms, and for any business connecting AI to its
                  own systems. Which record to trust, who checks the work, and what can go wrong.
                </p>
              </EditorialPageHeader>
            </div>
          </section>

          <section className="py-12 sm:py-16">
            <div className="editorial-rail">
              <ul className="border-t">
                {newestFirst.map((article) => (
                  <li key={article.slug} className="border-b">
                    <Link
                      href={`/blog/${article.slug}`}
                      className="hover:text-primary focus-visible:ring-ring grid gap-4 py-7 transition-colors focus-visible:ring-2 focus-visible:outline-none sm:grid-cols-[10rem_1fr_auto]"
                    >
                      <span className="text-muted-foreground text-sm">{article.category}</span>
                      <span>
                        <strong className="font-heading block text-2xl font-extrabold tracking-tight">
                          {article.title}
                        </strong>
                        <span className="text-muted-foreground mt-2 block text-sm leading-6">
                          {article.description}
                        </span>
                      </span>
                      <ArrowRight aria-hidden="true" className="h-5 w-5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
          <ClosingCall title="What’s your team still doing by hand?" ctaId="page-end:blog" />
        </main>
      </EditorialShell>
    </>
  );
}

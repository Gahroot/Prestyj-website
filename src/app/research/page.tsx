import type { Metadata } from "next";

import { pageMetadata } from "@/components/seo/page-metadata";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { ClosingCall } from "@/components/sections/closing-call";
import { EditorialShell } from "@/components/layout/editorial-shell";
import { EditorialPageHeader } from "@/components/layout/editorial-page-header";
import { researchArticles } from "@/lib/institutional/research";
import { sortNewestFirst } from "@/lib/institutional/article-order";
import { getArticleDates } from "@/lib/institutional/article-metadata";
import { blogSource } from "@/lib/source";

export const metadata: Metadata = pageMetadata({
  title: "AI Research for Real Estate and Client Firms",
  description:
    "Field notes on AI agents for real estate fund operations, diligence, investor reporting, portfolio intelligence, and commercial brokerage.",
  path: "/research",
});

const calculators = [
  ["Commercial brokerage inbound", "/commercial-real-estate-commission-calculator"],
] as const;

const newestFirst = sortNewestFirst(
  researchArticles,
  (slug) => getArticleDates(blogSource.getPage([slug])?.data).published,
);

export default function ResearchPage() {
  return (
    <EditorialShell>
      <main id="main-content" className="editorial-inner pb-0!">
        <section className="border-b">
          <div className="editorial-rail">
            <EditorialPageHeader title="What we’ve learned doing this work.">
              <p>
                No predictions about AI. These notes cover which record to trust, who checks the
                work and what to settle before you start. Most come from real estate. The problems
                don’t stop there.
              </p>
            </EditorialPageHeader>
          </div>
        </section>

        <section aria-labelledby="articles-title" className="border-b py-12 sm:py-16">
          <div className="editorial-rail">
            <h2 id="articles-title" className="font-heading text-3xl font-bold">
              Latest notes
            </h2>
            <ul className="mt-8 border-t">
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

        <section aria-labelledby="calculators-title" className="py-12 sm:py-16">
          <div className="editorial-rail">
            <h2 id="calculators-title" className="font-heading text-3xl font-bold">
              Calculators
            </h2>
            <p className="text-muted-foreground mt-4 max-w-2xl leading-7">
              Planning tools only. Outputs are estimates, not investment, legal, tax, or accounting
              advice.
            </p>
            <ul className="mt-8 grid border-t sm:grid-cols-2">
              {calculators.map(([label, href]) => (
                <li key={href} className="border-b sm:odd:border-r">
                  <Link
                    href={href}
                    className="flex items-center justify-between gap-4 py-6 sm:px-6 sm:odd:pl-0"
                  >
                    <span className="font-semibold">{label}</span>
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <ClosingCall title="What’s your team still doing by hand?" ctaId="page-end:research" />
      </main>
    </EditorialShell>
  );
}

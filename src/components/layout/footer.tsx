import Link from "next/link";
import type { ReactElement } from "react";

import { Wordmark } from "@/components/brand/logo";
import { PrivacyChoicesButton } from "@/components/privacy/tracking-consent";
import { audienceLinks, primaryCta } from "@/lib/nav-data";
import { cn } from "@/lib/utils";

const SUPPORT_EMAIL = "hello@prestyj.com";

type FooterLink = Readonly<{ href: string; label: string }>;

const columns: readonly Readonly<{ title: string; links: readonly FooterLink[] }>[] = [
  { title: "Who we help", links: audienceLinks },
  {
    title: "Real estate work",
    links: [
      { href: "/capabilities/deal-diligence", label: "Deal diligence" },
      { href: "/capabilities/fund-operations", label: "Fund operations" },
      { href: "/capabilities/investor-reporting", label: "Investor reporting" },
      { href: "/capabilities/portfolio-intelligence", label: "Portfolio intelligence" },
      { href: "/capabilities/origination", label: "Origination" },
      { href: "/capabilities/listing-media", label: "Listing media" },
    ],
  },
  {
    title: "Custom builds",
    links: [
      { href: "/custom-software-development", label: "Custom software" },
      { href: "/custom-ai-agents", label: "Custom AI agents" },
      { href: "/ai-operations-agents", label: "AI operations agents" },
      { href: "/ai-sales-agents", label: "AI sales agents" },
      { href: "/ai-marketing-agents", label: "AI marketing agents" },
      { href: "/enterprise-ai-automation", label: "Enterprise AI automation" },
    ],
  },
  {
    title: "Connectors",
    links: [
      { href: "/connectors", label: "All connectors" },
      { href: "/custom-claude-connectors", label: "Custom Claude connectors" },
      { href: "/done-for-you-claude-connectors", label: "Done-for-you connectors" },
      { href: "/custom-mcp-servers", label: "Custom MCP servers" },
      { href: "/custom-chatgpt-plugins", label: "Custom ChatGPT plugins" },
    ],
  },
  {
    title: "Prestyj",
    links: [
      { href: "/examples", label: "Sample answers" },
      { href: "/platform", label: "How it works" },
      { href: "/results", label: "Our work" },
      { href: "/pricing", label: "Pricing" },
      { href: "/research", label: "Research" },
      { href: "/about", label: "About" },
      { href: "/faq", label: "Questions" },
      { href: "/contact", label: "Contact" },
      { href: "/demo", label: "Try the voice agent" },
    ],
  },
];

const legal: readonly FooterLink[] = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/accessibility", label: "Accessibility" },
];

const linkClass =
  "text-muted-foreground hover:text-foreground inline-flex min-h-8 items-center text-sm hover:underline underline-offset-4";

export function Footer({
  appearance = "dark",
}: {
  appearance?: "dark" | "editorial";
}): ReactElement {
  return (
    <footer className="on-black border-t">
      <div
        className={cn(
          "py-16",
          appearance === "editorial" ? "editorial-rail" : "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8",
        )}
      >
        <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-5">
          {columns.map((column) => (
            <div key={column.title}>
              <h2 className="font-sans text-sm font-semibold">{column.title}</h2>
              <ul className="mt-3">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className={linkClass}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <Link href="/" aria-label="Prestyj home" className="mt-16 block">
          <Wordmark className="h-auto w-full max-w-3xl" />
        </Link>

        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t pt-6">
          <p className="text-muted-foreground mr-auto text-sm">
            &copy; {new Date().getFullYear()} Prestyj. All rights reserved.
          </p>
          <Link href={primaryCta.href} className={linkClass}>
            {primaryCta.label}
          </Link>
          <a href={`mailto:${SUPPORT_EMAIL}`} className={linkClass}>
            {SUPPORT_EMAIL}
          </a>
          <a
            href="https://www.linkedin.com/company/prestyj/"
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            LinkedIn
          </a>
          {legal.map((link) => (
            <Link key={link.href} href={link.href} className={linkClass}>
              {link.label}
            </Link>
          ))}
          <PrivacyChoicesButton />
        </div>
      </div>
    </footer>
  );
}

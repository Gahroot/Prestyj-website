import Link from "next/link";
import type { ReactElement } from "react";

import { Wordmark } from "@/components/brand/logo";
import { NavDropdown, NavbarMobile } from "@/components/layout/navbar-interactive";
import { Button } from "@/components/ui/button";
import { ctaDataProps } from "@/lib/attribution/cta";
import { isNavGroup, navLinks, primaryCta } from "@/lib/nav-data";
import { cn } from "@/lib/utils";

export const navLinkClass =
  "inline-flex min-h-11 items-center gap-1.5 px-3 text-sm font-medium whitespace-nowrap underline-offset-8 hover:underline";

export function Navbar({
  appearance = "dark",
}: {
  appearance?: "dark" | "editorial";
}): ReactElement {
  const editorial = appearance === "editorial";

  return (
    <header
      className={cn(
        "on-black inset-x-0 top-0 z-40 h-20 border-b",
        editorial ? "relative" : "absolute",
      )}
    >
      <div
        className={cn(
          "flex h-full items-center justify-between gap-4",
          editorial ? "editorial-rail" : "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8",
        )}
      >
        <Link href="/" aria-label="Prestyj home" className="inline-flex min-h-11 items-center">
          <Wordmark className="h-12 w-auto sm:h-14" />
        </Link>
        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center">
            {navLinks.map((link) => (
              <li key={link.label}>
                {isNavGroup(link) ? (
                  <NavDropdown group={link} triggerClassName={navLinkClass} />
                ) : (
                  <Link href={link.href} className={navLinkClass}>
                    {link.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
        <Button asChild className="hidden lg:inline-flex">
          <Link href={primaryCta.href} {...ctaDataProps("nav")}>
            {primaryCta.label}
          </Link>
        </Button>
        <NavbarMobile />
      </div>
    </header>
  );
}

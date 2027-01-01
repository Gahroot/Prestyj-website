import Link from "next/link";
import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { ctaDataProps } from "@/lib/attribution/cta";
import { primaryCta } from "@/lib/nav-data";

type ClosingCallProps = {
  title: string;
  /** Attribution id for the main button. */
  ctaId: string;
  href?: string;
  children?: string;
};

/** Final black band shared by every page: one line, one action, one fallback. */
export function ClosingCall({
  title,
  ctaId,
  href = primaryCta.href,
  children = "One question is enough to start. Describe it in plain words, or bring an example with the names taken out.",
}: ClosingCallProps): ReactElement {
  return (
    <section className="editorial-section on-black" aria-labelledby="closing-title">
      <div className="editorial-rail">
        <h2 id="closing-title" className="editorial-title max-w-4xl">
          {title}
        </h2>
        <p className="editorial-lead mt-5">{children}</p>
        <div className="editorial-actions">
          <Button asChild>
            <Link href={href} {...ctaDataProps(ctaId)}>
              {primaryCta.label}
            </Link>
          </Button>
          <Link href="/contact" className="editorial-text-link">
            Send a message instead
          </Link>
        </div>
      </div>
    </section>
  );
}

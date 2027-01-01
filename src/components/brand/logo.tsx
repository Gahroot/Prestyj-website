import type { ReactElement } from "react";

import { MARK_PATHS, MARK_VIEWBOX, WORDMARK_PATHS, WORDMARK_VIEWBOX } from "@/lib/brand/paths";

type LogoProps = { className?: string };

/** Full PRESTYJ wordmark. Decorative: the surrounding link or heading carries the name. */
export function Wordmark({ className }: LogoProps): ReactElement {
  return (
    <svg viewBox={WORDMARK_VIEWBOX} className={className} aria-hidden="true" focusable="false">
      <g fill="currentColor" fillRule="evenodd">
        {WORDMARK_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

/** Standalone P for compact placements. */
export function BrandMark({ className }: LogoProps): ReactElement {
  return (
    <svg viewBox={MARK_VIEWBOX} className={className} aria-hidden="true" focusable="false">
      <g fill="currentColor" fillRule="evenodd">
        {MARK_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactElement } from "react";

import styles from "@/components/sections/home/home.module.css";
import { examplePath, examples } from "@/lib/examples";

export function ExampleList({ exclude }: { exclude?: string }): ReactElement {
  return (
    <ul className="border-foreground border-t-2">
      {examples
        .filter((example) => example.slug !== exclude)
        .map((example) => (
          <li key={example.slug}>
            <Link href={examplePath(example.slug)} className={styles.rowLink}>
              <strong>{example.question}</strong>
              <span>
                <span className="text-foreground font-semibold">{example.verdict}</span>{" "}
                {example.answer}
              </span>
              <ArrowRight size={22} aria-hidden="true" />
            </Link>
          </li>
        ))}
    </ul>
  );
}

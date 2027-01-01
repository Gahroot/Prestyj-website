import Link from "next/link";
import type { ReactElement } from "react";
import { ArrowRight, Check } from "lucide-react";

import { proofRecords } from "@/lib/institutional/proof";
import { cn } from "@/lib/utils";

export function ProofRecords({ compact = false }: { compact?: boolean }): ReactElement {
  const records = compact ? proofRecords.slice(0, 3) : proofRecords;

  return (
    <section aria-labelledby="proof-title" className="editorial-section">
      <div className="editorial-rail">
        <div className="grid gap-8 border-b pb-10 lg:grid-cols-[0.75fr_1.25fr]">
          <h2 id="proof-title" className="editorial-title">
            {compact ? "Work we’ve built." : "Four systems, four kinds of work."}
          </h2>
          <p className="text-muted-foreground max-w-2xl text-lg leading-8">
            Real projects. Client names are removed, and each one is labeled by whether it’s running
            today.
          </p>
        </div>

        <ul>
          {records.map((record) => (
            <li
              key={record.name}
              className="grid gap-6 border-b py-8 last:border-b-0 lg:grid-cols-[0.6fr_1.2fr_1fr]"
            >
              <div>
                <p className="text-foreground inline-block border px-2 py-1 text-xs font-semibold">
                  {record.stage}
                </p>
                <h3 className="font-heading mt-3 text-xl font-bold">{record.name}</h3>
                <p className="text-primary mt-2 text-sm">{record.audience}</p>
              </div>
              <p className="text-muted-foreground max-w-2xl leading-7">{record.delivered}</p>
              <ul className="space-y-2 text-sm">
                {record.controls.map((control) => (
                  <li key={control} className="flex gap-2">
                    <Check
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 h-4 w-4 shrink-0",
                        record.stage === "Reference architecture"
                          ? "text-muted-foreground"
                          : "text-primary",
                      )}
                    />
                    <span>{control}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        {compact ? (
          <Link href="/results" className="editorial-text-link mt-4">
            See all our work <ArrowRight size={18} aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </section>
  );
}

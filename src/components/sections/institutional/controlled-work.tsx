import type { ReactElement } from "react";
import { ArrowRight, CheckCircle2, Database, FileOutput, UserCheck } from "lucide-react";

const steps = [
  {
    label: "Source",
    detail: "We read what you already keep. Your systems stay in charge.",
    examples: "Accounting, property system, client records, agreements, shared files",
    icon: Database,
  },
  {
    label: "Work",
    detail: "Prestyj does the repeat part.",
    examples: "Look up, compare, calculate, draft, remind",
    icon: ArrowRight,
  },
  {
    label: "Review",
    detail: "A person you name checks it and approves it.",
    examples: "Accountant, property manager, relationship lead, partner",
    icon: UserCheck,
  },
  {
    label: "Result",
    detail: "Finished work, ready to send or file.",
    examples: "Owner report, client statement, investor reply, updated record",
    icon: FileOutput,
  },
] as const;

export function ControlledWork(): ReactElement {
  return (
    <section aria-labelledby="controlled-work-title" className="border-b py-12 sm:py-16">
      <div className="editorial-rail">
        <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr]">
          <div>
            <h2
              id="controlled-work-title"
              className="font-heading text-3xl font-bold tracking-tight sm:text-4xl"
            >
              How a job gets done.
            </h2>
            <p className="text-muted-foreground mt-5 max-w-xl leading-7">
              Prestyj works on top of the systems you have. When records disagree, it tells you.
              When something’s missing, it says so. It doesn’t send anything past the person in
              charge.
            </p>
            <ul className="mt-8 space-y-3 text-sm">
              {[
                "Every figure shows where it came from and its date.",
                "Every conflict that matters goes to a person.",
                "Everything that leaves the firm has a name behind it.",
              ].map((item) => (
                <li key={item} className="flex gap-3">
                  <CheckCircle2
                    aria-hidden="true"
                    className="text-primary mt-0.5 h-4 w-4 shrink-0"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <ol className="border-t">
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.label}
                  className="grid gap-4 border-b py-6 sm:grid-cols-[3rem_1fr_1fr] sm:items-start"
                >
                  <span className="text-muted-foreground font-mono text-xs tabular-nums">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span>
                    <Icon aria-hidden="true" className="mb-3 h-5 w-5" />
                    <strong className="font-heading block text-lg">{step.label}</strong>
                    <span className="text-muted-foreground mt-1 block text-sm">{step.detail}</span>
                  </span>
                  <span className="text-muted-foreground text-sm leading-6">{step.examples}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}

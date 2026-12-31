"use client";

import { useState, type FormEvent, type ReactElement } from "react";

import { attribution } from "@/components/sections/first-win/api";
import {
  Muted,
  SelectField,
  StepTitle,
  TextField,
  type StepProps,
} from "@/components/sections/first-win/parts";
import { Button } from "@/components/ui/button";
import { trackGa4 } from "@/lib/attribution/gtag";
import { contactSchema, DECIDERS, TEAM_SIZES, TIMINGS } from "@/lib/first-win/contact";
import { trackEvent } from "@/lib/meta-pixel";

const TEXT_FIELDS = [
  { name: "name", label: "Name", type: "text", autoComplete: "name" },
  { name: "email", label: "Work email", type: "email", autoComplete: "email" },
  { name: "company", label: "Company", type: "text", autoComplete: "organization" },
  { name: "role", label: "Your role", type: "text", autoComplete: "organization-title" },
] as const;
const CHOICES = [
  { name: "teamSize", label: "How many people work there?", options: TEAM_SIZES },
  { name: "decider", label: "Who decides on this?", options: DECIDERS },
  { name: "timing", label: "When would you want the rest?", options: TIMINGS },
] as const;

export function ContactStep({ busy, act }: StepProps): ReactElement {
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const form = event.currentTarget;
    const parsed = contactSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      const first = [...TEXT_FIELDS, ...CHOICES].find((field) => next[field.name]);
      if (first) form.querySelector<HTMLElement>(`[name="${first.name}"]`)?.focus();
      return;
    }
    setErrors({});
    const params = attribution();
    const reply = await act("contact", { contact: parsed.data, attribution: params });
    if (!reply.newLead) return;
    trackGa4("generate_lead", params);
    trackEvent(
      "Lead",
      { email: parsed.data.email, firstName: parsed.data.name },
      { content_name: "first-win" },
    );
  };

  return (
    <form onSubmit={submit} noValidate>
      <StepTitle>Who should we write this up for?</StepTitle>
      <Muted className="mt-2">
        Next, you&apos;ll see what we&apos;ll build first, and what could come after.
      </Muted>
      <div className="mt-6 space-y-4">
        {TEXT_FIELDS.map((field) => (
          <TextField
            key={field.name}
            id={`fw-${field.name}`}
            required
            error={errors[field.name]}
            {...field}
          />
        ))}
        {CHOICES.map((field) => (
          <SelectField
            key={field.name}
            id={`fw-${field.name}`}
            required
            placeholder="Choose one"
            error={errors[field.name]}
            {...field}
          />
        ))}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="fw-website">Website</label>
          <input id="fw-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
      </div>
      <Button type="submit" size="lg" className="mt-6 h-12 w-full" disabled={busy}>
        {busy ? "Writing it up…" : "Show me the plan"}
      </Button>
      {busy ? <Muted>This can take up to a minute.</Muted> : null}
    </form>
  );
}

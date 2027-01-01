"use client";

import { useRef, useState, type FormEvent, type ReactElement } from "react";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/lib/meta-pixel";
import {
  AUM_BANDS,
  COMPANY_SIZES,
  FIRM_TYPES,
  asksCompanySize,
  type FirmType,
} from "@/lib/attribution/qualification";
import { capabilities } from "@/lib/institutional/capabilities";
import {
  qualificationFormSchema,
  type QualificationFormData,
} from "@/lib/validations/form-schemas";

export type QualificationData = QualificationFormData;

type FieldName =
  | "question"
  | "firstName"
  | "email"
  | "firmType"
  | "aumBand"
  | "companySize"
  | "workflow";
const FIELD_ORDER: readonly FieldName[] = [
  "question",
  "firstName",
  "email",
  "firmType",
  "aumBand",
  "companySize",
  "workflow",
];

interface QualificationFormProps {
  onComplete: (data: QualificationData) => void;
  initialWorkflow?: string;
  /** Preselected firm type, e.g. "other" for connector and custom-build services. */
  initialFirmType?: FirmType | "";
  /** Real estate workflow picker; hidden on the connector and custom-build paths. */
  showWorkflow?: boolean;
}

const inputClass =
  "bg-card focus-visible:ring-ring w-full rounded border px-4 py-3 transition-colors focus-visible:ring-2 focus-visible:outline-none";

type Draft = {
  question: string;
  firstName: string;
  email: string;
  firmType: string;
  aumBand: string;
  companySize: string;
  workflow: string;
};

export function QualificationForm({
  onComplete,
  initialWorkflow = "",
  initialFirmType = "",
  showWorkflow = true,
}: QualificationFormProps): ReactElement {
  const formRef = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState<Draft>({
    question: "",
    firstName: "",
    email: "",
    firmType: initialFirmType,
    aumBand: "",
    companySize: "",
    workflow:
      showWorkflow && capabilities.some((c) => c.slug === initialWorkflow) ? initialWorkflow : "",
  });
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});

  const update = (field: FieldName, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const result = qualificationFormSchema.safeParse({
      ...draft,
      aumBand: draft.firmType === "fund" && draft.aumBand ? draft.aumBand : undefined,
      companySize:
        asksCompanySize(draft.firmType) && draft.companySize ? draft.companySize : undefined,
    });
    if (!result.success) {
      const next: Partial<Record<FieldName, string>> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (typeof field === "string" && FIELD_ORDER.includes(field as FieldName)) {
          next[field as FieldName] ??= issue.message;
        }
      }
      setErrors(next);
      const first = FIELD_ORDER.find((field) => next[field]);
      if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    trackEvent("Lead", { email: result.data.email, firstName: result.data.firstName });
    onComplete(result.data);
  };

  const describedBy = (field: FieldName) => (errors[field] ? `${field}-error` : undefined);
  const errorText = (field: FieldName) =>
    errors[field] ? (
      <p id={`${field}-error`} className="text-destructive mt-1.5 text-sm">
        {errors[field]}
      </p>
    ) : null;
  const borderFor = (field: FieldName) => (errors[field] ? "border-destructive" : "border-input");

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="mx-auto w-full max-w-2xl" noValidate>
      <p className="sr-only" role="alert">
        {FIELD_ORDER.map((field) => errors[field])
          .filter(Boolean)
          .join(". ")}
      </p>
      <div className="space-y-5">
        <div>
          <label htmlFor="question" className="mb-1.5 block text-sm font-medium">
            What does your team keep doing by hand?{" "}
            <span className="text-muted-foreground font-normal">(optional)</span>
          </label>
          <p id="question-hint" className="text-muted-foreground mb-2 text-sm leading-6">
            One or two sentences is plenty. Leave out client names, account numbers and passwords.
          </p>
          <textarea
            id="question"
            name="question"
            rows={4}
            maxLength={1000}
            placeholder="Every month we compare the rent records with the accounts, and they never match."
            value={draft.question}
            aria-invalid={Boolean(errors.question)}
            aria-describedby={["question-hint", describedBy("question")].filter(Boolean).join(" ")}
            onChange={(event) => update("question", event.target.value)}
            className={cn(inputClass, borderFor("question"))}
          />
          {errorText("question")}
        </div>
        <div>
          <label htmlFor="firstName" className="mb-1.5 block text-sm font-medium">
            Name
          </label>
          <input
            id="firstName"
            name="firstName"
            type="text"
            autoComplete="name"
            placeholder="Jane Smith"
            required
            value={draft.firstName}
            aria-invalid={Boolean(errors.firstName)}
            aria-describedby={describedBy("firstName")}
            onChange={(event) => update("firstName", event.target.value)}
            className={cn(inputClass, borderFor("firstName"))}
          />
          {errorText("firstName")}
        </div>
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
            Work email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="jane@firm.com"
            required
            value={draft.email}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={describedBy("email")}
            onChange={(event) => update("email", event.target.value)}
            className={cn(inputClass, borderFor("email"))}
          />
          {errorText("email")}
        </div>
        <div>
          <label htmlFor="firmType" className="mb-1.5 block text-sm font-medium">
            Firm type
          </label>
          <select
            id="firmType"
            name="firmType"
            required
            value={draft.firmType}
            aria-invalid={Boolean(errors.firmType)}
            aria-describedby={describedBy("firmType")}
            onChange={(event) => update("firmType", event.target.value)}
            className={cn(inputClass, borderFor("firmType"))}
          >
            <option value="" disabled>
              Select one
            </option>
            {FIRM_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
          {errorText("firmType")}
        </div>
        {draft.firmType === "fund" ? (
          <div>
            <label htmlFor="aumBand" className="mb-1.5 block text-sm font-medium">
              Assets under management
            </label>
            <select
              id="aumBand"
              name="aumBand"
              required
              value={draft.aumBand}
              aria-invalid={Boolean(errors.aumBand)}
              aria-describedby={describedBy("aumBand")}
              onChange={(event) => update("aumBand", event.target.value)}
              className={cn(inputClass, borderFor("aumBand"))}
            >
              <option value="" disabled>
                Select one
              </option>
              {AUM_BANDS.map((band) => (
                <option key={band.value} value={band.value}>
                  {band.label}
                </option>
              ))}
            </select>
            {errorText("aumBand")}
          </div>
        ) : null}
        {asksCompanySize(draft.firmType) ? (
          <div>
            <label htmlFor="companySize" className="mb-1.5 block text-sm font-medium">
              Company size
            </label>
            <select
              id="companySize"
              name="companySize"
              required
              value={draft.companySize}
              aria-invalid={Boolean(errors.companySize)}
              aria-describedby={describedBy("companySize")}
              onChange={(event) => update("companySize", event.target.value)}
              className={cn(inputClass, borderFor("companySize"))}
            >
              <option value="" disabled>
                Select one
              </option>
              {COMPANY_SIZES.map((size) => (
                <option key={size.value} value={size.value}>
                  {size.label}
                </option>
              ))}
            </select>
            {errorText("companySize")}
          </div>
        ) : null}
        {showWorkflow ? (
          <div>
            <label htmlFor="workflow" className="mb-1.5 block text-sm font-medium">
              Real estate topic{" "}
              <span className="text-muted-foreground font-normal">(optional)</span>
            </label>
            <select
              id="workflow"
              name="workflow"
              value={draft.workflow}
              onChange={(event) => update("workflow", event.target.value)}
              className={cn(inputClass, "border-input")}
            >
              <option value="">Not sure yet</option>
              {capabilities.map((capability) => (
                <option key={capability.slug} value={capability.slug}>
                  {capability.navLabel}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
      <div className="mt-6">
        <Button type="submit" size="lg" className="w-full">
          See available times
          <ArrowRight aria-hidden="true" className="ml-2 h-4 w-4" />
        </Button>
      </div>
      <p className="text-muted-foreground mt-5 text-center text-xs leading-5">
        Your answers, and how you found this site, are attached to the Cal.com booking so we can
        route it. See our{" "}
        <a href="/privacy" className="hover:text-foreground underline underline-offset-2">
          privacy policy
        </a>
        .
      </p>
    </form>
  );
}

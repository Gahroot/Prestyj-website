import type { ComponentProps, ReactElement, ReactNode } from "react";

import type { Reply } from "@/components/sections/first-win/api";
import type { ProspectView } from "@/lib/first-win/view";
import { cn } from "@/lib/utils";

export type StepProps = {
  view: ProspectView;
  busy: boolean;
  /** Sends a change, then shows whichever step the server says is next. */
  act: (path: string, body?: unknown, method?: "POST" | "DELETE") => Promise<Reply>;
};

export function StepTitle({ children }: { children: ReactNode }): ReactElement {
  return (
    <h1 data-step-title tabIndex={-1} className="outline-none">
      {children}
    </h1>
  );
}

export function Muted({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("text-muted-foreground mt-3 text-sm leading-7", className)}>{children}</p>
  );
}

export function List({ items }: { items: readonly string[] }): ReactElement {
  return (
    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

const control =
  "bg-card text-foreground focus-visible:ring-ring block w-full rounded border px-4 py-3 text-base focus-visible:ring-2 focus-visible:outline-none";

type FieldProps = { id: string; label: string; help?: string; error?: string | undefined };

function Field({ id, label, help, error, children }: FieldProps & { children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {help ? (
        <p id={`${id}-help`} className="text-muted-foreground mb-2 text-sm leading-6">
          {help}
        </p>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-destructive mt-1.5 text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const described = ({ id, help, error }: FieldProps) => ({
  id,
  "aria-invalid": Boolean(error),
  "aria-describedby":
    [help ? `${id}-help` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined,
  className: cn(control, error ? "border-destructive" : "border-input"),
});

export function TextField({
  label,
  help,
  error,
  ...input
}: FieldProps & Omit<ComponentProps<"input">, "id">): ReactElement {
  const field = { id: input.id, label, ...(help ? { help } : {}), error };
  return (
    <Field {...field}>
      <input {...input} {...described(field)} />
    </Field>
  );
}

export function TextArea({
  label,
  help,
  error,
  ...input
}: FieldProps & Omit<ComponentProps<"textarea">, "id">): ReactElement {
  const field = { id: input.id, label, ...(help ? { help } : {}), error };
  return (
    <Field {...field}>
      <textarea {...input} {...described(field)} />
    </Field>
  );
}

export function SelectField({
  label,
  help,
  error,
  options,
  placeholder,
  ...input
}: FieldProps &
  Omit<ComponentProps<"select">, "id"> & {
    options: readonly { value: string; label: string }[];
    placeholder?: string;
  }): ReactElement {
  const field = { id: input.id, label, ...(help ? { help } : {}), error };
  return (
    <Field {...field}>
      <select {...input} {...described(field)}>
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

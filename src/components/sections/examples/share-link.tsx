"use client";

import { useState, type ReactElement } from "react";

import { Button } from "@/components/ui/button";

/** Copies a page address so a partner can pass one example along. */
export function ShareLink({ url }: { url: string }): ReactElement {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button type="button" variant="outline" onClick={() => void copy()}>
        {status === "copied" ? "Link copied" : "Copy link to share"}
      </Button>
      <p role="status" className="text-muted-foreground text-sm break-all empty:hidden">
        {status === "failed" ? `Couldn’t copy. The link is ${url}` : ""}
      </p>
    </div>
  );
}

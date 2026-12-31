"use client";

import Cal, { getCalApi } from "@calcom/embed-react";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";

import { attribution } from "@/components/sections/first-win/api";
import { Muted, StepTitle, type StepProps } from "@/components/sections/first-win/parts";
import { CAL_LINK } from "@/components/booking/cal-link";
import { Button } from "@/components/ui/button";
import { toCalMetadataConfig } from "@/lib/attribution/first-touch";
import { trackGa4 } from "@/lib/attribution/gtag";
import { trackEvent } from "@/lib/meta-pixel";
import { siteConfig } from "@/lib/site-config";

/** The browser only passes on the booking's id. The server checks it with Cal.com. */
export function BookingStep({ view, busy, act }: StepProps): ReactElement {
  const [message, setMessage] = useState<string | null>(null);
  const [pickAgain, setPickAgain] = useState(false);
  const reported = useRef<string | null>(null);
  const waiting = Boolean(view.booking?.beingChecked) && !pickAgain;

  const report = async (uid: string | null): Promise<void> => {
    const reply = await act("booking", { uid });
    setMessage(reply.message ?? null);
    setPickAgain(false);
    if (reply.newlyBooked) {
      trackEvent("Schedule");
      trackGa4("book_demo", attribution());
    }
  };
  const reportRef = useRef(report);
  useEffect(() => {
    reportRef.current = report;
  });

  useEffect(() => {
    let active = true;
    const onBooked = (event: { detail: { data: { uid?: string | undefined } } }) => {
      const { uid } = event.detail.data;
      if (!active || !uid || reported.current === uid) return;
      reported.current = uid;
      void reportRef.current(uid);
    };
    const ready = getCalApi().then((cal) => {
      if (!active) return cal;
      cal("ui", {
        theme: "light",
        hideEventTypeDetails: false,
        layout: "month_view",
        styles: { branding: { brandColor: "#292a24" } },
      });
      cal("on", { action: "bookingSuccessfulV2", callback: onBooked });
      return cal;
    });
    return () => {
      active = false;
      void ready.then((cal) => cal("off", { action: "bookingSuccessfulV2", callback: onBooked }));
    };
  }, []);

  const { contact } = view;
  const config = useMemo(
    () => ({
      name: contact?.name ?? "",
      email: contact?.email ?? "",
      ...toCalMetadataConfig(attribution()),
      theme: "light" as const,
    }),
    [contact?.name, contact?.email],
  );

  if (waiting) {
    return (
      <>
        <StepTitle>We&apos;ve got your booking.</StepTitle>
        <p role="status" className="mt-3 text-sm leading-7">
          {message ?? "We're confirming it now. We start building once that's done."}
        </p>
        <Button
          type="button"
          size="lg"
          className="mt-6 h-12 w-full"
          disabled={busy}
          onClick={() => void report(null)}
        >
          {busy ? "Checking…" : "Check again"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="mt-2 h-11 w-full"
          disabled={busy}
          onClick={() => setPickAgain(true)}
        >
          Book a different time
        </Button>
      </>
    );
  }

  return (
    <>
      <StepTitle>Pick a time to see it working.</StepTitle>
      <Muted className="mt-2">
        We start building as soon as you book
        {view.files.length > 0 ? ", from the files you sent" : ", using sample data"}. Keep the
        email as {contact?.email} so we can match the call to your answers.
      </Muted>
      <p role="status" className="mt-3 text-sm leading-6 empty:hidden">
        {busy ? "Confirming your call…" : message}
      </p>
      <div className="mt-5 min-h-[600px]">
        <Cal calLink={CAL_LINK} style={{ width: "100%", minHeight: "600px" }} config={config} />
      </div>
      <Muted>
        Calendar not showing? Email{" "}
        <a href={`mailto:${siteConfig.email}`} className="underline underline-offset-2">
          {siteConfig.email}
        </a>{" "}
        and we&apos;ll set a time.
      </Muted>
    </>
  );
}

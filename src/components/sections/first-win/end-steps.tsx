"use client";

import Link from "next/link";
import type { ReactElement } from "react";

import { BriefText } from "@/components/sections/first-win/brief-step";
import { List, Muted, StepTitle, type StepProps } from "@/components/sections/first-win/parts";
import { Button } from "@/components/ui/button";

function callTime(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
}

export function DoneStep({ view }: StepProps): ReactElement {
  const { brief, booking } = view;
  return (
    <>
      <StepTitle>
        {booking?.building ? "You're booked. We're building it now." : "You're booked."}
      </StepTitle>
      {booking?.callAt ? (
        <p className="mt-3 text-base leading-7">{callTime(booking.callAt)}</p>
      ) : null}
      <Muted>
        {booking?.building
          ? "You'll use it for the first time on the call. There's nothing else to do before then."
          : "We'll go through where it stands on the call."}
      </Muted>
      {brief ? (
        <div className="mt-6 border-t pt-5">
          <h3 className="text-lg leading-snug">{brief.firstWin.title}</h3>
          <p className="mt-3 text-sm font-medium">What we&apos;ll check together</p>
          <List items={brief.passChecks} />
        </div>
      ) : null}
      <Muted>
        Need another time? Use the link in your calendar email.
        {view.files.length > 0 ? (
          <>
            {" "}
            Want your files deleted? Email{" "}
            <a href="mailto:privacy@prestyj.com" className="underline underline-offset-2">
              privacy@prestyj.com
            </a>
            .
          </>
        ) : (
          " It will open with sample data, so you can see how it works before sharing anything."
        )}
      </Muted>
    </>
  );
}

export function NotAFitStep({ view }: StepProps): ReactElement {
  return (
    <>
      <StepTitle>Here&apos;s your plan, but not a free build.</StepTitle>
      {view.notFit.map((reason) => (
        <Muted key={reason}>{reason}</Muted>
      ))}
      <Muted>
        The plan is yours to keep. You can hand it to anyone who builds this kind of thing for you.
      </Muted>
      {view.brief ? (
        <div className="mt-6">
          <h3 className="text-xl leading-snug">{view.brief.firstWin.title}</h3>
          <BriefText brief={view.brief} />
        </div>
      ) : null}
      <Button asChild variant="outline" size="lg" className="mt-2 h-12 w-full">
        <Link href="/contact">Ask us a question</Link>
      </Button>
    </>
  );
}

export function ExpiredStep({ busy, act }: StepProps): ReactElement {
  return (
    <>
      <StepTitle>This request has ended.</StepTitle>
      <Muted>Any files you sent have been deleted. You can start a new one.</Muted>
      <Button
        type="button"
        size="lg"
        className="mt-6 h-12 w-full"
        disabled={busy}
        onClick={() => void act("session", undefined, "DELETE")}
      >
        Start again
      </Button>
    </>
  );
}

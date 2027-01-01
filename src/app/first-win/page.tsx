import type { Metadata } from "next";
import type { ReactElement } from "react";

import { FirstWinFlow } from "@/components/sections/first-win/first-win-flow";
import { pageMetadata } from "@/components/seo/page-metadata";
import { freshView } from "@/lib/first-win/view";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "What Work Do You Want AI to Handle?",
    description:
      "Tell us what work you want AI to handle. We build it free, and you see it working on our call.",
    path: "/first-win",
  }),
  robots: { index: false, follow: false },
};

const details = [
  {
    title: "Who it's for",
    body: "Any business with work it wants off its team's plate. It suits firms that look after other people's money, property or private information especially well.",
  },
  {
    title: "What you send",
    body: "Up to three files you can already export: a report, a spreadsheet, a PDF or a screenshot. Take out anything sensitive first. No files? We use made-up sample data instead.",
  },
  {
    title: "When we build it",
    body: "As soon as you book. You see it for the first time on the call.",
  },
  {
    title: "What you see on the call",
    body: "It working. You use it yourself and check it against the list you wrote.",
  },
  {
    title: "What you have to change",
    body: "Nothing. Keep the tools you have. Your files are copies, so nothing in it moves.",
  },
  {
    title: "What it costs",
    body: "The first build is free for firms that fit, one per company. If you want to keep it and build the rest, we'll agree a price before any paid work starts.",
  },
  {
    title: "Who owns it",
    body: "You do, if you go ahead. If you're paying to build it, you should own it. We may reuse general building blocks, never your information.",
  },
  {
    title: "What happens to your files",
    body: "We use them only for this build. They're deleted within 30 days, or sooner if you ask.",
  },
] as const;

export default function FirstWinPage(): ReactElement {
  return (
    <FirstWinFlow
      initial={freshView()}
      details={
        <dl>
          {details.map((row) => (
            <div key={row.title} className="border-t py-4 text-base leading-7">
              <dt className="font-medium">{row.title}</dt>
              <dd className="text-muted-foreground mt-1">{row.body}</dd>
            </div>
          ))}
        </dl>
      }
    />
  );
}

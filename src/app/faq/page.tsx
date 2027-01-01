import type { Metadata } from "next";

import { pageMetadata } from "@/components/seo/page-metadata";

import { ClosingCall } from "@/components/sections/closing-call";
import { EditorialShell } from "@/components/layout/editorial-shell";
import { EditorialPageHeader } from "@/components/layout/editorial-page-header";
import { FAQJsonLd } from "@/components/seo/json-ld";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { homepageFaqs } from "@/lib/homepage-faq-data";

export const metadata: Metadata = pageMetadata({
  title: "Frequently Asked Questions",
  description:
    "What Prestyj does, who it helps, where your data lives, what happens when the AI doesn't know, how it works with your software and what it costs.",
  path: "/faq",
});

export default function FAQPage() {
  return (
    <>
      <FAQJsonLd faqs={homepageFaqs} />
      <EditorialShell>
        <main id="main-content" className="editorial-inner pb-0!">
          <div className="editorial-rail">
            <EditorialPageHeader title="Fair questions before you trust us with the work." />
          </div>

          <section className="border-b pb-12">
            <div className="editorial-rail">
              <Accordion type="single" collapsible className="max-w-4xl border-t">
                {homepageFaqs.map((faq, index) => (
                  <AccordionItem key={faq.question} value={`item-${index}`}>
                    <AccordionTrigger className="py-6 text-left text-lg font-medium hover:underline">
                      {faq.question}
                    </AccordionTrigger>
                    <AccordionContent className="text-muted-foreground max-w-3xl pb-6 leading-7">
                      {faq.answer}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
          </section>

          <ClosingCall title="Still have a question?" ctaId="page-end:faq" />
        </main>
      </EditorialShell>
    </>
  );
}

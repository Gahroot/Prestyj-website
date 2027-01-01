"use client";

import Script from "next/script";
import Link from "next/link";
import styles from "@/components/privacy/tracking-consent.module.css";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { MARKETING_CONSENT_STORAGE_KEY, OPEN_PRIVACY_CHOICES_EVENT } from "@/lib/consent";
import { CONSENT_CHANGED_EVENT, GTAG_SCRIPT_ID, ensureGtag } from "@/lib/attribution/gtag";
import { LINKEDIN_PARTNER_ID, PIXEL_ID } from "@/lib/meta-pixel";
type Consent = "granted" | "denied";

function persistConsent(value: Consent): void {
  window.localStorage.setItem(MARKETING_CONSENT_STORAGE_KEY, value);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${MARKETING_CONSENT_STORAGE_KEY}=${value}; Path=/; Max-Age=31536000; SameSite=Strict${secure}`;
  window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
}

declare global {
  interface Navigator {
    globalPrivacyControl?: boolean;
  }
}

export function TrackingConsent(): React.ReactElement {
  const [consent, setConsent] = useState<Consent | null>(null);
  const [open, setOpen] = useState(false);
  const [gpcActive, setGpcActive] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const gpc = navigator.globalPrivacyControl || document.cookie.includes("prestyj-gpc=1");
    const saved = window.localStorage.getItem(MARKETING_CONSENT_STORAGE_KEY);

    queueMicrotask(() => {
      setGpcActive(gpc);
      if (gpc) {
        persistConsent("denied");
        setConsent("denied");
      } else if (saved === "granted" || saved === "denied") {
        persistConsent(saved);
        setConsent(saved);
      } else {
        setOpen(true);
      }
    });
  }, []);

  useEffect(() => {
    const reopen = () => {
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpen(true);
    };
    window.addEventListener(OPEN_PRIVACY_CHOICES_EVENT, reopen);
    return () => window.removeEventListener(OPEN_PRIVACY_CHOICES_EVENT, reopen);
  }, []);

  useEffect(() => {
    if (open && returnFocusRef.current) panelRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    let frame = 0;
    const keepFocusVisible = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const active = document.activeElement;
        if (!(active instanceof HTMLElement) || active === document.body || panel.contains(active))
          return;
        const control = active.getBoundingClientRect();
        const banner = panel.getBoundingClientRect();
        if (
          control.bottom > banner.top - 12 &&
          control.top < banner.bottom &&
          control.right > banner.left &&
          control.left < banner.right
        ) {
          window.scrollBy({ top: control.bottom - banner.top + 12, behavior: "instant" });
        }
      });
    };
    const resize = new ResizeObserver(() => {
      document.documentElement.style.setProperty(
        "--privacy-clearance",
        `${panel.offsetHeight + 32}px`,
      );
      keepFocusVisible();
    });
    resize.observe(panel);
    document.addEventListener("focusin", keepFocusVisible);
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", keepFocusVisible);
      document.documentElement.style.removeProperty("--privacy-clearance");
    };
  }, [open]);

  const choose = (next: Consent) => {
    const gpc = navigator.globalPrivacyControl || document.cookie.includes("prestyj-gpc=1");
    const resolved = next === "granted" && gpc ? "denied" : next;
    persistConsent(resolved);
    setConsent(resolved);
    setOpen(false);
    returnFocusRef.current?.focus();
    returnFocusRef.current = null;
  };

  return (
    <>
      {consent === "granted" ? (
        <>
          {/* One gtag.js loader shared by Google Ads and GA4 (configured in ensureGtag). */}
          <Script
            id="google-gtag"
            src={`https://www.googletagmanager.com/gtag/js?id=${GTAG_SCRIPT_ID}`}
            strategy="afterInteractive"
            onReady={() => {
              ensureGtag();
            }}
          />
          {LINKEDIN_PARTNER_ID ? (
            <Script id="linkedin-insight" strategy="afterInteractive">
              {`_linkedin_partner_id = "${LINKEDIN_PARTNER_ID}";
window._linkedin_data_partner_ids = window._linkedin_data_partner_ids || [];
window._linkedin_data_partner_ids.push(_linkedin_partner_id);
(function(l){if(!l){window.lintrk=function(a,b){window.lintrk.q.push([a,b])};window.lintrk.q=[]}
var s=document.getElementsByTagName("script")[0];var b=document.createElement("script");
b.type="text/javascript";b.async=true;b.src="https://snap.licdn.com/li.lms-analytics/insight.min.js";
s.parentNode.insertBefore(b,s)})(window.lintrk);`}
            </Script>
          ) : null}
          <Script id="meta-pixel" strategy="afterInteractive">
            {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}
(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','${PIXEL_ID}');fbq('track','PageView');`}
          </Script>
        </>
      ) : null}

      {open ? (
        <section
          role="dialog"
          aria-modal="false"
          ref={panelRef}
          tabIndex={-1}
          aria-labelledby="privacy-choices-title"
          className={styles.panel}
        >
          <h2 id="privacy-choices-title" className={styles.title}>
            Privacy choices
          </h2>
          <p className={styles.description}>
            The site works without marketing tracking. Allow Google Analytics, Google Ads, Meta, and
            LinkedIn measurement? Change your choice anytime.{" "}
            <Link href="/privacy">Privacy policy</Link>
            {gpcActive
              ? " Your browser's Global Privacy Control signal keeps marketing tracking off."
              : ""}
          </p>
          <div className={styles.actions}>
            <Button
              type="button"
              variant="outline"
              className={styles.choice}
              onClick={() => choose("denied")}
            >
              Reject marketing tracking
            </Button>
            <Button
              type="button"
              variant="outline"
              className={styles.choice}
              onClick={() => choose("granted")}
              disabled={gpcActive}
            >
              Allow marketing tracking
            </Button>
          </div>
        </section>
      ) : null}
    </>
  );
}

export function PrivacyChoicesButton(): React.ReactElement {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_PRIVACY_CHOICES_EVENT))}
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring min-h-6 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
    >
      Privacy choices
    </button>
  );
}

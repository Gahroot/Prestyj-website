import Link from "next/link";
import { ArrowDown } from "lucide-react";
import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { ctaDataProps } from "@/lib/attribution/cta";
import { manualJobs } from "@/lib/manual-work";
import { primaryCta, secondaryCta } from "@/lib/nav-data";

import styles from "./home.module.css";

export function Hero(): ReactElement {
  return (
    <section className={`on-black ${styles.hero}`} aria-labelledby="hero-title">
      <div className="editorial-rail">
        <h1 id="hero-title" className="editorial-display">
          <span>You bought the software.</span>
          <span>Your team still does the work by hand.</span>
        </h1>
        <div className={styles.heroGrid}>
          <div className={styles.heroText}>
            <p>
              Prestyj builds and runs custom software that takes over the chasing, checking and
              retyping. It works with the systems you have and follows your rules.
            </p>
            <p>For firms trusted with other people’s money, property or private information.</p>
            <div className="editorial-actions">
              <Button asChild>
                <Link href={primaryCta.href} {...ctaDataProps("home-hero")}>
                  {primaryCta.label}
                </Link>
              </Button>
              <a href="#sample-answer" className="editorial-text-link">
                {secondaryCta.label}
              </a>
            </div>
          </div>
          <nav aria-label="Everyday problems" className={styles.said}>
            {manualJobs.map((job) => (
              <a key={job.id} href={`#${job.id}`}>
                {job.said}
                <ArrowDown size={20} aria-hidden="true" />
              </a>
            ))}
          </nav>
        </div>
      </div>
    </section>
  );
}

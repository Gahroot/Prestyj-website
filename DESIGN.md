# Prestyj Design System

## Product direction

Approved January 2027. Visitors should recognize their own manual work within five seconds, inspect a complete example without signing up, then bring one question to a conversation. Positioning rules live in `CLAUDE.md`. Dated sections further down record earlier work and do not override this one.

## Identity

- **Logo:** the 230 + 77 masters in `public/brand`. Use `Wordmark` or `BrandMark` from `src/components/brand/logo.tsx`. Never redraw, stretch, recolor beyond black or white, or set body text in Gothic lettering. Use the P alone only for compact placements. Write "Prestyj" in prose.
- **Color:** black and white. Header, hero, closing call and footer are black bands using the `.on-black` class, which remaps the semantic tokens. Green, amber and red are for status and errors only.
- **Highlighter:** `--highlight` marks only the sentence in a document that decides an answer. Never use it as decoration.
- **Type:** Archivo for headings, Inter for reading and controls, Georgia (`--font-document`) only inside sample documents.
- **Shape:** hairline rules, 2px corners, no shadows, gradients, glass or hover lift.

## Rules

- Use semantic tokens from `globals.css`. No literal colors in components, except where an image renderer or third-party embed needs them.
- Use `EditorialShell` once per page, `editorial-rail` for width and `ClosingCall` to end a page.
- Label every sample as made up. Label real work by status, with client names removed.
- A withheld view must not contain the protected facts, excerpts or file names.
- The booking question goes to the booking and the team. Keep it out of analytics and out of clickable URLs.
- Motion is user-triggered, short and off under reduced motion. WCAG 2.2 AA is the floor.
- No emoji, mixed icon sets, fake terminals, invented metrics or generated em dashes.

## Canonical components

- `Hero`, `ManualWork`: homepage recognition and the four everyday jobs. Each job has a shareable `#hash`.
- `SampleAnswer`, `ExampleList`: complete sample answers, also at `/examples/[slug]`.
- `ClosingCall`: the closing invitation on every page.
- `EvidenceLedger`: capability index in the buyer's vocabulary.
- `ControlledWork`: source to agent to review to work-product sequence.
- `ProofRecords`: anonymized, stage-labeled project evidence.
- `CapabilityPage`: asks, source systems, review boundary, and outputs.
- `AudiencePage`: recognized pain, outcomes, systems, and relevant capabilities.
- `TrackingConsent`: equal accept/reject controls and persistent privacy choices.

## Responsive behavior

- Wide layouts use two-column editorial compositions and ledger rows.
- Intermediate layouts preserve one shared content rail and readable line length.
- Narrow layouts stack terms above details without changing content order.
- Primary actions remain visible without covering content.
- No horizontal scrolling is required at 320 CSS pixels.

## Accessibility and trust

- Native links, buttons, labels, lists, headings, and landmarks are the default.
- Focus is shown with `focus-visible`, not sticky pointer focus.
- Interactive status uses text and `aria-live` where calculations or submissions update.
- AI voice interactions are labeled before microphone or call action.
- Public legal pages avoid certification or unsupported conformance claims.
- Vendor names describe possible systems and are not partnerships or prebuilt integration claims.

## Content authenticity

- Proof comes from the inspected repositories and carries an honest stage: In production, Live, or Reference architecture.
- Reference architecture never receives a live status indicator.
- No fabricated testimonials, customer logos, authors, ROI metrics, or scarcity.
- Archived SMB content remains in source for reversibility but cannot render on canonical public routes.

## Layout lab

`/layout-lab` is an unlinked prototype surface for comparing 24 complete homepage concepts without changing the production homepage. Shared `noindex, nofollow` metadata keeps it out of search results, but the route is not access control and contains no confidential material.

The concepts use six structural families: editorial, evidence ledger, workbench, proof first, narrative, and conversion. Every family exposes the same buyer decision through a different scan path: work to complete, source, agent action, human review, finished work product, and access request.

The lab reuses canonical positioning, outcomes, capabilities, proof records, dark tokens, Manrope and Inter, shadcn primitives, and Lucide icons. The contact sheet is intentionally dense because side-by-side comparison is its sole task; full prototypes load on separate static routes.

Observed references include Hebbia, Rogo, Dealpath, Juniper Square, Cherre, Northspyre, Vanta, Harvey, Palantir, Linear, Apple, and Sanity. Their names describe structural inspiration only. The lab does not copy source, wording, images, logos, trade dress, or interaction sequences, and does not claim affiliation or conversion performance.

A concept remains a prototype until it is explicitly selected. Promotion requires a separate focused change to `/`, a content and accessibility review, and the normal production release checks. The current homepage remains the rollback-safe source of truth during review.

## Approved public redesign inventory

The verified current surface is 34 URLs plus 404: 16 static routes in `src/lib/institutional/site-map.ts`, six capability routes, three audience routes, and nine allowed articles. The approved audit counted five capabilities; implementation preserved the existing sixth route, portfolio intelligence. That module remains the route/allowlist source of truth; legacy redirects and sitemap exclusions stay intact.

- Static: `/`, `/platform`, `/results`, `/pricing`, `/about`, `/book-demo`, `/contact`, `/faq`, `/demo`, `/blog`, `/research`, `/pilot`, `/privacy`, `/terms`, `/accessibility`, `/commercial-real-estate-commission-calculator`.
- Product/audience: workflow-led rows showing delivered work, sources, and review requirements, not repeated feature cards.
- Work/company: stage-labeled proof records, operating principles, scoped pricing drivers, and a sequential pilot.
- Forms: concise context beside the form; preserve booking and contact integrations. The phone-only agent form is visible immediately, with unchecked consent and one Call me action.
- Research: quiet ruled article rows; articles and legal pages use a readable prose measure without changing substantive content.
- Calculator: assumptions beside the estimate, stacked on mobile; formulas and disclaimer unchanged.
- Recovery: 404 uses the same shell with useful current destinations.

### Selected Refero evidence

Research inspected two full style references (Claude `5369aa4f-1813-4e6d-949e-32a75ff7d920`, Anthropic `72140292-15fd-4052-bf1b-ecfa9eda9d9a`) and eight rendered screens. These are layout observations, not conversion claims or reusable proprietary assets.

| Screen             | Reference                              | Application                                |
| ------------------ | -------------------------------------- | ------------------------------------------ |
| Intercom contact   | `fcf7e4cc-8b90-4ad4-92b1-4910c8cfb8a2` | Dominant form beside brief context         |
| Anthropic contact  | `5da39bbd-4399-4d06-b4f8-a716a9da93e5` | Paper surface, labeled fields, calm rhythm |
| Airtable finance   | `03c2dab1-dd39-47e7-9853-579689aa58da` | Concrete workflow and work product         |
| Anthropic research | `91285208-9ba3-4a4d-990e-0f1c957ca83a` | Ruled editorial rows                       |
| Anthropic privacy  | `7f3d23d8-2028-497e-bc98-3ff19e9bbbbd` | Narrow reading measure                     |
| Mercury calculator | `39edb610-efa3-48de-a48c-2b1259e9fea7` | Working calculator before promotion        |
| Stripe pricing     | `8cae768b-6693-455e-a79f-8e7897862216` | Clear scope and cost drivers               |
| Cohere pricing/FAQ | `c67cd36e-92b6-4a0c-a05f-f5bfc7aec364` | Ruled disclosures                          |

Reference URLs: `https://refero.design/pages/<screen-id>`. Reject dark bands, gradients, invented dashboards, logo walls, floating decoration, and consumer pricing tiers. The memorable element is source-backed work, not an orb or animated illustration.

### Callback and verification contract

The agent page requests a phone call through the existing proxy, not browser audio. Show config loading, ready, validation, submitting, accepted, unavailable, rate-limit, and recoverable failure states. Preserve numbers on errors; announce status; prevent duplicates; never automatically retry a timed-out call. Accepted does not mean connected. No inbound agent number is verified.

Validate affirmative consent and normalized phone numbers both client-side and at the proxy. Bound request size and external waits, cancel on unmount, and never log phone numbers/provider bodies. Upstream abuse controls, recording/disclosures, and real delivery remain release gates until verified with authorized access.

Verify all current routes and changed families at desktop/mobile, 320px, 768px, 200% zoom, keyboard, reduced motion, forced colors, and first-visit privacy state. Capture evidence and record limitations, including unavailable assistive-technology checks; no accessibility/legal certification is implied.

## Local implementation evidence (24 September 2026)

- All 34 current URLs and the 404 render one light shell, one main landmark, and one page title. Chromium route scans found no automated WCAG-tagged violations after correcting legal-link styling. This is not a conformance claim.
- Desktop/mobile screenshots cover 20 page families. Additional checks cover 320px, 768px, a 720px layout viewport equivalent to 200% browser zoom on a 1440px window, and 200% root text size across all 35 surfaces. Native browser zoom and assistive-technology testing remain unverified.
- Callback form + local API + loopback stub exercised accepted, invalid, missing-consent, rate-limited, unavailable, config failure/retry, upstream failure, and timeout paths. Network rejection is also covered by proxy unit tests. No real calls, messages, emails, or bookings were sent.
- Contact and booking delivery were intercepted. The real read-only Cal.com scheduler rendered in light mode. Actual booking completion and call delivery remain unverified.
- The visual revision fixed first-visit privacy-banner focus obstruction and portaled-menu keyboard focus, retained button boundaries in forced colors, reduced excess form-header spacing, and removed a decorative shield icon. Final rendered rubric: 21/24; accessibility remains partial pending real assistive-technology/cross-browser review.
- Evidence and local harnesses: `.ezcoder/redesign/`. Full handoff: `.ezcoder/redesign/verification.md`. These generated artifacts are intentionally ignored by git.
- Public callback release is blocked until upstream abuse protection and recording/disclosure behavior are verified. Client duplicate prevention is not a rate limit.

## Capability and engagement refinement (25 September 2026)

### Design read and direction

- Scope: the six `/capabilities/*` pages and `/pricing`. These are marketing pages for institutional operators evaluating one workflow, not a live application or a self-serve checkout.
- Primary job: understand the finished work product and its review rule, then book a workflow demo. The first screen now pairs the claim and action with a structured deliverables brief. Source systems, agent work, boundaries, and related reading follow.
- Preserve the existing paper canvas, dark ink, editorial display type, sans-serif utility text, 76rem content rail, 4px corners, and Lucide icons. Reuse `EditorialShell`, `EditorialPageHeader`, `Button`, shared focus rules, and the existing capability data. Scoped layout rules live in `workflow-pages.module.css`; no additional client components, dependencies, fonts, or media are introduced.
- Engagements uses the same visual anatomy for the four things to bring to a scoping conversation, followed by the three engagement phases and a labeled scope ledger. There are no invented prices, customer metrics, or application states.

### Refero evidence and thesis

Inspected one full style reference and three screen images through the authorized MCP:

- Symbolic.ai style `b49ec76c-1410-44cb-9de1-b5ac58255949`: light paper and document-led hierarchy. Retain local typography and colors rather than importing its brand, layered papers, or large radii.
- Attio workflow screen `cf1fbace-3c05-4823-be80-49333e704b03`: separate the work, context, and review information. Borrow grouping, not the editor chrome or colored nodes.
- Airtable finance screen `03c2dab1-dd39-47e7-9853-579689aa58da`: pair concrete workflows with visible outputs; use asymmetry to distinguish explanation from evidence.
- Stripe pricing screen `8cae768b-6693-455e-a79f-8e7897862216` is the contrast: clear cost-driver grouping is relevant, transaction rates and colorful plan cards are not.

Thesis: a readable workflow brief, not another feature-card grid. A single white document surface contains the deliverables and review rule; neutral bands separate source mechanics and next steps. No animation, decorative gradients, floating cards, dashboard fixtures, or hover lift. The critique removed repeated file icons (some outputs are meetings, not files) and a redundant panel subtitle.

### Responsive and interaction contract

- The hero and supporting sections use two aligned columns at 1024px and above, one content-first column below. Explicit `minmax(0, 1fr)` tracks and word wrapping preserve narrow reflow with enlarged text.
- Native links handle booking, field notes, and in-page navigation. Shared keyboard focus, button states, and 44px action targets are retained. Static briefs do not imply loading, success, or live workflow status.
- Review owners, investment-judgment limits, investor boundaries, consent requirements, and media-disclosure text remain sourced from the unchanged capability records. No tracking, submissions, payments, or data processing changed. These are engineering controls, not legal advice or a compliance assessment.

### Verification evidence

- Chromium checked all seven routes at 320px, 768px, and 1440px: HTTP 200, one H1 and main landmark, no horizontal overflow, and working section links. All seven also pass the 320px layout with 200% root text size. The initial enlarged-text overflow was reproduced and fixed at the shared grid owner.
- Axe WCAG-tagged scans of the changed main content report zero violations for all seven routes at 320px and 1440px. Keyboard testing covered skip-to-content, breadcrumb, visible 2px CTA focus, booking navigation, and Back. No browser page errors occurred.
- Listing media and Engagements additionally pass RTL reflow and render with reduced motion and forced colors. Accessibility-tree snapshots preserve the reading order and meaningful link labels. No new forms, media, gestures, timers, or asynchronous states are present.
- Muted text `#62635b` measures 5.77:1 on the page, 6.08:1 on white, and 5.18:1 on the muted review surface.
- Before/after desktop and phone captures are in `.ezcoder/screenshots/`; the repeatable local harness and semantic snapshots are in `.ezcoder/workflow-refresh/` (ignored artifacts).
- Final visual rubric: 22/24. Specificity, hierarchy, composition, consistency, typography, surfaces, static interaction states, responsive behavior, motion, and content authenticity score 2 each; accessibility and distinctiveness score 1 each. The layout intentionally extends the site's existing visual identity.
- Unverified: real screen-reader output, native browser zoom, Safari/Firefox, and field performance. Automated scans and Chromium checks do not establish WCAG conformance. Deployment and a complete accessibility release audit are outside this pass.

## Release checks

- Desktop and narrow screenshots for home, platform, capability, audience, research, access request, and privacy choices.
- Keyboard pass for navigation, dropdown, consent, accordions, forms, calculator, and voice-demo controls.
- 200% zoom and narrow reflow pass.
- Confirm zero Google, Meta, or LinkedIn network requests before consent.
- Confirm Global Privacy Control leaves marketing scripts disabled.
- Run project tests, typecheck, lint, and production build.
- Scan canonical rendered pages for banned legacy terms and obsolete prices.

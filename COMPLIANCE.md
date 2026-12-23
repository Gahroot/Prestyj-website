# Compliance Register

## 2026-12-23 contact form and text permission: scoped update

Engineering guidance, not legal advice. Based on `79b5adf`; not a full review.

- **RUNTIME:** `/contact` has an optional, unticked, texts-only box. A number without the tick sends no permission. Checked in Chromium at 390px and 1280px against a stand-in CRM.
- **RUNTIME (CRM tests):** The CRM stores the exact wording, page and time, never overrides STOP, and never calls or texts from this form.
- **CODE:** `/privacy` and `/terms` gained a "Text messages" section. The CRM's ad-audience feature starts from Apollo lists and uses contacts only to exclude people; recheck the "not shared for their own marketing" sentence if that changes.
- **Open:** No carrier texting registration exists yet. Legal entity, retention schedule and legal wording still need qualified review.

## 2026-09-27 search-content work — scoped update

Engineering/editorial guidance, not legal advice. Working tree based on `7e9f2b1`; not a full-site legal, security, accessibility, or performance reassessment. Earlier findings not explicitly checked here remain historical, not newly cleared.

- **RUNTIME:** Retrieved an aggregate Search Console baseline through the existing read-only credential path. Credentials and raw query data remain ignored; no tracking, audience upload, campaign, paid promotion, or outreach was added.
- **CODE:** Two new guides distinguish custom agent workflows from an AI operating layer. Examples are labeled fictional. No customer results, certifications, guaranteed integrations, universal price, or ranking promise was invented. Anthropic's workflow guidance was read and cited with its limited role stated.
- **CODE:** Copy follows the user's explicit request to target “custom AI agents” and “AI operating systems” while remaining specific to institutional real estate. Existing pending review records and unrelated edits were not marked approved or changed.
- **Release boundary:** The guides are registered in the local site, not deployed. Author attribution, qualified editorial review, and the existing release gates remain unapproved; build and search checks do not supply that approval. No domain, deployment, credential, consent, or production setting was changed.
- **Not rechecked:** Existing callback, admin, tracking, retention, legal-entity, and jurisdiction findings. No full dependency, history, or security audit was performed for this scoped SEO change.

## 2026-09-25 traffic operations — scoped update

Engineering guidance, not legal advice. Reviewed against working tree based on `72743f8`; this is not a full-site compliance or security reassessment.

- **RUNTIME:** Resend reports a verified sending domain but zero contacts and zero broadcasts. No outreach, contact import, campaign or paid promotion was performed. A configured sender is not evidence of recipient consent.
- **RUNTIME:** Google Search Console access and the public sitemap were verified. The current sitemap was resubmitted. These operations do not establish a traffic or ranking gain.
- **CODE / tested:** IndexNow CLI candidates now come from the institutional sitemap registry, with live canonical/noindex checks before notification. Archived and draft pages are not promoted. Regression coverage is in `scripts/seo/indexnow-urls.test.ts`.
- **Not checked or changed:** existing tracking/consent flows, contact-form processing, jurisdiction assumptions, and `/api/indexnow` authorization. That older endpoint uses a public ownership key as its bearer credential; it was not used for these operations and is not a suitable private administrative boundary. Existing register entries below remain historical unless separately reverified.

Snapshot: 27 August 2026 · Reviewed by: EZ Coder compliance-guard · **NOT LEGAL ADVICE**

Code state: uncommitted institutional website rewrite. Re-check against the final commit before relying on this register.

## 24 September 2026: scoped redesign follow-up

Base commit: `0e5eb36`, plus uncommitted public-site redesign. **Engineering guidance, not legal advice.** This is a scoped callback/accessibility follow-up, not a new full compliance or security audit. Earlier ledger entries not explicitly rechecked below are historical and must be reverified before release.

| ID      | Severity | Evidence                                                                                                                                                              | Current status and required action                                                                                                                                                                                                    |
| ------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CALL-01 | BLOCKER  | CODE: the public callback proxy has consent/phone validation, bounded requests and deadlines, but no verified distributed abuse control                               | Public callback release remains blocked. Verify upstream per-number/IP/account limits and spend/frequency controls with authorized service access. Duplicate prevention in the browser is not a rate limit.                           |
| CALL-02 | LAWYER   | CODE: an unchecked one-call consent box and persistent AI disclosure precede submission; RUNTIME: consent-free requests were rejected in tests                        | Recording behavior, spoken disclosures, consent evidence retention and jurisdiction-specific requirements remain unverified. Provider payload was preserved; local consent is not asserted to be a provider recording-consent record. |
| AI-01   | MEDIUM   | RUNTIME: phone-only form identifies the agent as AI before consent; accepted copy says request accepted, not connected                                                | Visible disclosure and local consent gate verified against a loopback stub. Actual delivery and call content were deliberately not exercised.                                                                                         |
| A11Y-01 | HIGH     | RUNTIME: 35 surfaces scanned with axe; keyboard navigation/forms/FAQ/calculator tested; literal contrast measured; privacy-panel focus obstruction fixed and retested | Partial verification only. Native screen-reader use, actual browser zoom, Safari/Firefox, physical devices and a complete per-criterion audit remain open. No accessibility certification is implied.                                 |
| PRIV-03 | MEDIUM   | RUNTIME: initial/denied browser captures attempted no external tracking requests; first-visit banner and footer re-entry remain available                             | This pass changed focus clearance only, not consent decisions. Prior granted-consent and GPC findings were not comprehensively reverified.                                                                                            |

Consent validation, payload bounds, safe error mapping and callback forwarding are covered by the existing Vitest runner (28 added tests). Real browser/component/API integration used a local stub; no real calls or messages were sent. Legal wording and dates in the public legal/accessibility pages were preserved. See `.ezcoder/redesign/verification.md` for scope, evidence, and remaining release gates.

## 24 September 2026: institutional content-evidence controls

Scoped against base `0e5eb36` plus the existing dirty working tree. **Engineering/editorial guidance, not legal advice.** This is not a new full-site compliance review; the callback, privacy, legal-entity and accessibility findings above remain unchanged and are not cleared by content checks.

- CODE: the 18-deliverable ledger records required reviewer roles and leaves approval, release and measurement observations empty until evidenced. Eight new articles and two reference assets remain outside the public MDX collection.
- RUNTIME: repository tests reproduce the synthetic waterfall and ten-case evaluation arithmetic. These examples are explicitly not customer results, investment recommendations or validated benchmarks.
- CODE: voice/LP/waterfall content requires context-specific legal, security or fund-accounting review as recorded in the ledger. No statutory deadline, universal consent rule or regulatory certification is claimed.
- RUNTIME: the active draft runner was tested offline for inert output, path/overwrite rejection, preserved user files, and no public registration or publishing side effects. No real model generation, outreach, call or deployment was performed in this implementation.
- RUNTIME: GSC read-only exports were retrieved through the existing ignored credential path without printing keys; only a sanitized aggregate is included in the new baseline. Raw query data remains ignored and must not be committed without sensitivity review.

Residual release gates: qualified subject-matter review, source rights and confidentiality review, accurate author attribution, and separate deployment/distribution authorization. No existing legal or security blocker is resolved merely by publishing an educational checklist.

## Assumed exposure profile

- **Confirmed:** Public website on `prestyj.com`, real contact and booking data, public AI voice demo.
- **Confirmed:** Google Ads, Meta, and LinkedIn marketing measurement; Cal.com scheduling; CRM forwarding.
- **Confirmed:** Hosted Stripe webhook remains for historical transactions; new public checkout is retired.
- **Assumed:** Reachable worldwide, so US and EU/UK privacy and accessibility duties may apply.
- **Assumed:** Visitors may include minors, but the business service is not directed to them.
- **Unknown:** Contracting legal entity, registered address, formal retention schedule, vendor DPAs, backup and incident procedures.

## Coverage ledger

### Security pre-deploy blockers

| #   | Checklist item                                    | Status                  | Evidence                                                                                       |
| --- | ------------------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------- |
| 1   | Secrets absent from client/repo                   | unverified              | `.env*` ignored; history and deployed bundles not scanned in this pass                         |
| 2   | Row-level security on client-reachable tables     | n-a                     | Marketing site has no client database SDK                                                      |
| 3   | Service/admin key absent from browser             | pass                    | Public integrations use server routes or public identifiers                                    |
| 4   | Server-side object authorization                  | unverified              | Admin, affiliate, embed, and audit APIs were not fully reviewed in this positioning pass       |
| 4a  | Defaults do not grant access                      | unverified              | Database schemas were not fully reviewed                                                       |
| 4b  | Tenant identity not accepted from client          | unverified              | Operational product APIs need a separate authorization review                                  |
| 5   | No mass assignment                                | pass for changed forms  | Zod schemas and explicit CRM payloads are used                                                 |
| 6   | No string-built queries from input                | pass for changed forms  | Changed endpoints do not build queries                                                         |
| 7   | Internal endpoints authenticated; webhooks signed | partial                 | Stripe webhook verifies `stripe-signature`; all admin/internal routes need separate review     |
| 8   | Storage not publicly writable/listable            | n-a                     | No changed upload or storage flow                                                              |
| 9   | Expensive/abusable endpoints rate-limited         | unverified              | Earlier proxy-rate-limit claim is not evidence for the callback; see CALL-01 release blocker   |
| 10  | Password hashing                                  | n-a for public site     | No public account/password flow in canonical site                                              |
| 11  | Secure session cookies                            | unverified              | Admin/affiliate sessions outside rewrite scope                                                 |
| 12  | JWT verification                                  | unverified              | Operational APIs outside rewrite scope                                                         |
| 13  | Safe CORS                                         | pass for changed routes | No permissive credentialed CORS added                                                          |
| 14  | Card data does not touch origin                   | pass for new site       | Direct website checkout retired; historical Stripe webhook receives provider events only       |
| 14b | Financial/identity data encrypted                 | n-a for changed site    | No such fields added                                                                           |
| 15  | PII absent from logs                              | partial                 | Contact CRM response body logging removed; all legacy APIs need separate review                |
| 16  | HTTPS and HSTS                                    | partial                 | Production URL is HTTPS and CSP upgrades insecure requests; deployed HSTS not runtime-verified |
| 17  | No SSRF from user URLs                            | pass for changed site   | No user-supplied URL fetch added                                                               |
| 18  | Backups and restore tested                        | unverified              | External operational prerequisite                                                              |

### Universal public-site duties

| #   | Checklist item                               | Status                            | Evidence                                                                                   |
| --- | -------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------ |
| U1  | Privacy notice and request path              | implemented, not legally reviewed | `/privacy`, `privacy@prestyj.com`                                                          |
| U2  | Non-essential scripts blocked before consent | pass                              | RUNTIME: zero Google, Meta, or LinkedIn requests before choice; requests begin after grant |
| U3  | Tracking recipients disclosed                | implemented                       | Google Ads, Meta, LinkedIn, and Cal.com named in `/privacy`                                |
| U4  | Global Privacy Control honored               | pass                              | RUNTIME: `Sec-GPC: 1` disables grant action and produces zero marketing requests           |
| U5  | Contact form notice and retention            | partial                           | Notice and policy added; automated deletion schedule remains open                          |
| U6  | Legal entity identified                      | fail                              | Repository does not contain a confirmed contracting entity or address                      |
| U7  | Marketing email/SMS consent                  | partial                           | Changed forms trigger neither automated call nor text; legacy send systems need review     |

### Accessibility checks

| #   | Checklist item                    | Status                   | Evidence                                                                                      |
| --- | --------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------- |
| A1  | Meaningful image alternatives     | pass in new canonical UI | New pages do not add unlabelled meaningful images                                             |
| A2  | Form labels and instructions      | pass in changed forms    | Visible `Label`, error text, and privacy notice                                               |
| A3  | Keyboard operation                | partial                  | Native links/buttons/Radix primitives used; complete manual pass pending                      |
| A4  | Color contrast                    | unverified               | Existing token palette retained; literal contrast was not measured across all states          |
| A5  | Visible focus                     | implemented              | New interactive elements use `focus-visible` rings                                            |
| A6  | Audio/video controls and captions | partial                  | Voice demo is user-triggered and disclosed; transcript/media equivalence needs runtime review |
| A7  | Page language                     | pass                     | Root `<html lang="en">`                                                                       |
| A8  | Zoom/reflow/mobile                | unverified               | Requires rendered 200% zoom and narrow viewport pass                                          |
| A9  | Reduced motion                    | partial                  | Autoplay marquee and global ambient animation removed; complete motion audit pending          |

## Findings

| ID       | Severity | Trigger                                       | Evidence                                        | Obligation                                                       | Status                                              | Guard                                             |
| -------- | -------- | --------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------- |
| PRIV-01  | BLOCKER  | Ad pixels previously loaded on first paint    | RUNTIME: zero marketing requests before choice  | Prior permission and easy rejection                              | Fixed and runtime verified                          | Keep the Playwright network probe                 |
| PRIV-02  | HIGH     | Global Privacy Control                        | RUNTIME: header test and disabled grant control | Keep marketing tracking off                                      | Fixed and runtime verified                          | Keep the Playwright GPC probe                     |
| DATA-01  | HIGH     | Contact and booking retention                 | DEDUCED: no deletion job or schedule found      | Delete CRM/form data on a defined schedule                       | Open                                                | Owner and CRM configuration required              |
| LEGAL-01 | LAWYER   | Contracting entity unknown                    | CODE: no confirmed entity/address in repo       | Identify contracting party in signed terms                       | Open                                                | Owner and counsel input required                  |
| A11Y-01  | HIGH     | Public interactive site                       | CODE: canonical pages and forms                 | Manual keyboard, zoom, contrast, and assistive-technology review | Open                                                | Release checklist; automated scan recommended     |
| AI-01    | MEDIUM   | User-facing voice agent                       | CODE: `/demo`                                   | Persistent AI disclosure and recording consent                   | Implemented; runtime pending                        | Verify disclosure before microphone/call action   |
| SMS-01   | HIGH     | Legacy voice/SMS systems exist                | CODE: repository APIs                           | One consent, suppression, quiet-hours, and frequency chokepoint  | Outside canonical rewrite; separate review required | Do not market automated outreach until reviewed   |
| OPS-01   | HIGH     | Operational admin/affiliate/embed APIs remain | CODE: `src/app/api`                             | Full auth, authorization, session, and tenant review             | Open                                                | Separate defensive review required                |
| CLAIM-01 | MEDIUM   | AI and production claims                      | CODE: institutional proof registry              | Keep dated evidence and honest stage labels                      | Implemented                                         | Central `proof.ts`; no reference card marked live |
| PAY-01   | MEDIUM   | Historical Stripe webhook remains             | CODE: signed webhook                            | Preserve signature verification; avoid unconsented ad disclosure | Meta CAPI removed; webhook retained                 | Existing signature check                          |

## Implemented in this pass

- Marketing scripts moved behind equal accept/reject controls.
- Global Privacy Control disables marketing measurement.
- Footer exposes Privacy choices at all times.
- Contact and booking notices state what happens to submitted details.
- New public checkout, founding-cohort, and lead-magnet endpoints return `410 Gone`.
- Server-side Meta purchase attribution was removed from the historical Stripe webhook.
- Privacy, website terms, and accessibility pages were rewritten without certification claims.
- Fabricated or irrelevant public testimonials, scarcity, pricing tiers, and author profiles are no longer on canonical routes.

## Open: owner action required

1. Confirm the legal entity name, registered address, and governing-law/counsel position for paid agreements.
2. Set and implement CRM, scheduling, voice-demo, log, and backup retention periods.
3. Confirm vendor agreements and data-processing terms for Cal.com, CRM/telephony, hosting, Google, Meta, and LinkedIn.
4. Commission a separate security review of admin, affiliate, embed, audit, and messaging APIs before representing enterprise readiness.

## Needs a lawyer

- Contracting entity, governing law, dispute terms, and paid-engagement templates.
- The privacy notice and data-transfer terms for actual customer jurisdictions and deployment model.
- Call recording, automated voice, and SMS consent rules for every state/country where the live agent will operate.
- Any use of AI output in investment, housing, screening, or other regulated decisions.

## Re-verify before relying

The legal reference snapshot is dated 11 August 2026. Re-verify current privacy, tracking, communications, AI-disclosure, accessibility, and state-law requirements with qualified counsel before launch.

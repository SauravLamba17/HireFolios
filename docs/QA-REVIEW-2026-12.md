# External QA review — Hirefolios, December 2026

Independent, click-by-click review of Hirefolios as Simplen's HR, interviewers, manager, admin, the lobby TV and the
candidate would use it. Report only: **nothing in the app was changed**. Date of the test run: 02 Dec 2026 (IST evening).

## How the test was run

| Item | Detail |
|---|---|
| Build | Production build (`NEXT_DIST_DIR=.next-verify npm run build`), standalone server on `http://127.0.0.1:3197`, Node.js 24.15, deletion job off for the test server (`PURGE_JOB=off`) |
| Database | Permanent dev PostgreSQL 16.15. All test data in the **demo tenant** only (`npm run demo:seed` with a throwaway demo-admin password passed as an environment variable, never written to `.env`). The `simplen` tenant was not touched |
| Browser | Real, visible (headed) Google Chrome driven step by step through Playwright, one browser window per role open at the same time (admin, 2× HR, 3 interviewers, manager, lobby TV) so live updates could be watched. Chrome's fake webcam (two devices). The desktop app's built-in browser was checked first but cannot save screenshots, upload files or hold several sign-ins, so it was not used for the run |
| Sizes | 1366×768 (main), 1024×768, 1920×1080 (TV and wide desk) |
| Data | 20 demo candidates + 19 walk-ins registered through the UI (new, returning, cooldown, do-not-rehire, same name, Hindi name, very long name, exactly 18, under 18, duplicate mobile, two desks at once), 22 interviews, then 10,000 generated candidates in the demo tenant for the heavy-page timings |
| Screenshots | `qa/screenshots/` (gitignored; they contain demo personal data). File names are cited as `NNN-…` below. One screenshot that showed a typed test password was deleted; the 2FA key was masked before its screenshot |
| Tools | axe-core 4 (already in `node_modules`) for WCAG 2.1 AA, Chrome DevTools network throttling for "Slow 3G", `taskkill` for the server-restart test |

Times in "Persona notes" are **automation times plus an estimate for a human**, based on the number of required
inputs. No real HR person used the system in this run.

---

## 1. Executive summary

**Verdict: ready for a Simplen pilot — YES, WITH FIXES.** The core day works end to end: intake, consent, tokens, the
drive board, interviews, the lobby TV, offers, reports, privacy requests, exports, two-factor sign-in, lockout and role
permissions all behaved correctly in a real browser, and recovery from a session expiry or a server restart was
graceful. Nothing blocked testing. But seven **Major** issues should be fixed before go-live: three let one person end
up with duplicate visits that then corrupt their status, three are candidate-facing privacy / legal problems (the
consent screen, the notice wording, a published notice that changes later), and one is a missing correction path for a
rights request.

**Counts:** 0 Blocker · **7 Major** · 34 Minor · 4 Cosmetic · 9 Suggestion (54 findings, QA-001 … QA-054).

### Top 10 issues in plain language

1. **The candidate can reach HR screens from the consent screen** (QA-005). While the screen is turned to the candidate,
   pressing "/" opens the hidden HR search; typing a name and Enter opens another person's full profile (tags, contact
   log, CTC). Tab also walks into the HR menu. Reproduced 2/2.
2. **The same person can be registered twice on the same day for the same job** (QA-001). The "Already registered
   today" box is only a warning; Save gives a second token. Reproduced 2/2.
3. **Two HR desks saving the same new mobile at the same moment both get tokens** (QA-002); one name silently
   overwrites the other. Reproduced 2/2.
4. **A duplicate visit then hides the real result** (QA-003). Rahul was Selected on D-013; his accidental second visit
   (D-025) was marked no-show, and now his profile says "No show", the offer box is gone and "Joining soon" says
   "no offer recorded".
5. **A published privacy notice changes after the fact** (QA-007). The notice text pulls the photo / data days from the
   current retention settings, so changing retention from 180 to 200 days rewrote what earlier candidates "agreed to".
   Reproduced 2/2.
6. **The starting notice text is not accurate for every install** (QA-006): it says data "stay on our office computer"
   (not true on AWS/S3), shows "Notice draft-2026-11-10" to the candidate, and does not mention the 24-month
   talent-pool keep period the second tick box triggers.
7. **HR cannot correct most of a candidate's details** (QA-039). "Correct details" covers only name, mobile, email, city
   and date of birth; experience, CTC, education, notice, certifications, software, languages and skills cannot be fixed
   from the profile, so a correction request cannot be completed.
8. **Typed intake is lost on in-app navigation** (QA-009). A header link or the quick-look drops a half-finished
   registration without asking (a browser "leave?" prompt only appears on reload / close).
9. **A manager cannot directly list "people we rejected for cost who scored well"** (QA-032). It takes reading the
   Suggestions page (each person shown twice), and Reports have counts but no way to click through to the people.
10. **Admin first-time setup is heavy** (QA-037): Settings → Lists shows 99 "Sample" marks that each need their own Save,
    Jobs / rounds / reasons / retention are one very long page, and there is no setup checklist.

### Scores (out of 10)

| Area | Score | Why |
|---|---|---|
| Usability | **6.5** | Clear wording, keyboard-first intake, good empty states; but heavy admin setup, silent redirects, lost forms, manager questions need several pages |
| Reliability | **7** | Recovers from session expiry and server restart, no crashes, live updates reconnect; but duplicate visits and the status corruption they cause |
| Security / privacy | **7** | Role and tenant checks held on every page and API tried (401/403/404), files 404 after erasure, lockout, 2FA, audit; but the consent-screen escape, notice accuracy and the retroactive notice change |
| Visual polish | **7** | Consistent components, no sideways scroll at 1024–1920, one-row header; contrast failures on chips and step labels, truncation, first screen of Candidates is all filters |
| Completeness vs docs | **7.5** | Almost everything promised in the docs exists and works; gaps: correction scope, no "Withdrawal" request kind, no print / Hindi token, no drill-down |

---

## 2. Findings

Severity: **Blocker** (stops a drive) · **Major** (wrong data, privacy or legal risk, or a daily pain) · **Minor** ·
**Cosmetic** · **Suggestion**. Effort: **S** < 1 h · **M** < half a day · **L** > half a day.
"Repro" = times reproduced / times tried.

### 2.1 Findings table

| ID | Title | Area / page | Role | Severity | Type | Repro | Effort | Screenshot |
|---|---|---|---|---|---|---|---|---|
| QA-001 | Same mobile + same position + same day can be registered again | Intake | HR | **Major** | bug | 2/2 | M | 040 |
| QA-002 | Two desks saving the same new mobile at once: two tokens, one name overwritten | Intake | HR | **Major** | bug | 2/2 | M | 038, 039 |
| QA-003 | A later duplicate visit hides the Selected visit (status, offer box, joining list) | Profile, Joining soon | HR | **Major** | bug | 1/1 (deterministic) | M | 060 |
| QA-004 | Name keeps internal multiple spaces | Intake | HR | Minor | bug | 1/1 | S | (Excel) |
| QA-005 | Candidate on the consent screen can open HR quick-look and other profiles | Intake → Consent | Candidate | **Major** | security | 2/2 | S | 019, 020, 112 |
| QA-006 | Starting notice text inaccurate / incomplete (office computer, "draft", pool period) | Consent, Settings → Notice | Candidate, Admin | **Major** | copy / legal | 1/1 | S | 018, 022 |
| QA-007 | Published notice text changes when retention settings change | Settings → Notice / retention | Admin | **Major** | bug / legal | 2/2 | M | 106, 113 |
| QA-008 | Notice editor: confirm before validation, Hindi not flagged when only English edited, "Ltd.'s" | Settings → Notice | Admin | Minor | UX / copy | 1/1 | S | 072–074 |
| QA-009 | In-app navigation drops a half-typed intake without asking | Intake | HR | Minor | UX | 2/2 | M | 021 |
| QA-010 | First digit lost when typing the mobile while the page loads | Intake | HR | Minor | bug | 3/3 | S | — |
| QA-011 | Non-PDF file named .pdf accepted at CV step, refused only at Save with raw MIME text | Intake → CV / Save | HR | Minor | bug / copy | 1/1 | S | 030 |
| QA-012 | Under-18 refused only by a browser bubble showing a date | Intake → Details | HR | Minor | UX / copy | 1/1 | S | 037 |
| QA-013 | Form errors: focus stays on the button; native bubbles mixed with own messages | Intake, Settings | HR, Admin | Minor | accessibility | 1/1 | S | 014, 015 |
| QA-014 | Save review shows only name, mobile, position, CV, consent | Intake → Save | HR | Suggestion | UX | — | S | 029 |
| QA-015 | Token screen English only, no print / slip, clears in 30 s | Intake → Token | Candidate | Suggestion | missing feature | — | M | 031 |
| QA-016 | Cooldown warning also fires for non-skill rejections (notice, cost, shift) | Intake → Mobile | HR | Minor | UX / logic | 1/1 | S | 033 |
| QA-017 | Returning candidate must re-pick "source"; no "Returning / HR call-back" option | Intake | HR | Suggestion | UX | — | S | — |
| QA-018 | Position radio group: every option is a Tab stop | Intake | HR | Minor | accessibility | 1/1 | S | — |
| QA-019 | No current employer / designation, alternate mobile or locality fields | Intake | HR | Suggestion | missing feature | — | M | 013 |
| QA-020 | End-of-day on-screen summary misses offer-declined / joined; "Selected 1" | Drive → End of day | HR | Minor | bug | 1/1 | S | 107 |
| QA-021 | TV keeps "Now calling" after the room / day ends; shows Chrome error page while server is down | Lobby TV | Display | Minor | UX | 1/1 | M | 051, 091, 092 |
| QA-022 | Deactivated interviewer's panel stays "Available" with Assign next | Drive board | HR, Admin | Minor | bug | 1/1 | S | 102 |
| QA-023 | Reopen drive does not restore the panels closed by End of day | Drive board | HR | Minor | UX | 1/1 | S | — |
| QA-024 | At 1366 the waiting list starts below panels and the add-panel form | Drive board | HR | Suggestion | visual | — | S | 036 |
| QA-025 | Manual-pick list shows only token + name (two "Rahul Kumar") | Drive board | HR | Cosmetic | UX | 1/1 | S | 036 |
| QA-026 | Interviewer: no "saved" confirmation, stale error text, "HR only" cost box shown | Interview | Interviewer | Minor | UX / copy | 1/1 | S | 046–048 |
| QA-027 | Scores are optional by default, so suggestions can't work for unscored rounds | Settings → rounds | Admin | Suggestion | UX | — | S | 002 |
| QA-028 | Drive board 1.7–1.85 s and Joining soon 1.6 s with 10,000 candidates | Drive, Joining soon | HR | Minor | performance | 2/2 | M | — |
| QA-029 | "Mark joined" allowed while offer is only "Offered", before the joining date; irreversible | Profile → Offer | HR | Minor | UX / logic | 1/1 | S | 056 |
| QA-030 | Declined-offer reasons include skill categories; "Good but high cost" suggested when asked < offered | Profile → Offer, Suggestions | HR | Minor | logic | 1/1 | S | 057, 058 |
| QA-031 | "Offer offered at 3.4 LPA" | Joining soon | HR | Cosmetic | copy | 1/1 | S | — |
| QA-032 | Manager can't filter "rejected for cost, scored well"; Suggestions show each person twice; Reports have no drill-down | Suggestions, Pool, Reports, Candidates | Manager | Minor | missing feature | 1/1 | M | 052–054 |
| QA-033 | All-zero ranking weights accepted | Settings → Rediscovery | Admin | Minor | validation | 2/2 | S | 076 |
| QA-034 | Bulk list: bare score number, "List built" shown before building, push saved with a default name | Bulk hiring | HR | Cosmetic | UX | 1/1 | S | 077–079a |
| QA-035 | Call-backs list includes someone in the building; stale "Call-back set." after withdrawal; contact form defaults "Other" | Call-backs, Profile | HR | Minor | UX | 1/1 | S | 062, 067, 081 |
| QA-036 | HR sets "Do not contact" with one click, no confirm (only admin can undo) | Profile | HR | Minor | UX | 1/1 | S | 065 |
| QA-037 | First-time admin setup: 99 per-item Saves in Lists, one very long settings page, no checklist | Settings | Admin | Minor | UX | — | M | 002, 070 |
| QA-038 | Staff role changes the moment the select changes (no confirm, no message) | Staff | Admin | Minor | security / UX | 1/1 | S | 102 |
| QA-039 | "Correct details" covers only 5 fields | Profile | HR | **Major** | missing feature / privacy | 1/1 | M | 103 |
| QA-040 | Pages a role can't use redirect silently to its home page | All | All | Minor | UX | 4 roles | S | — |
| QA-041 | Audit log hard to read (raw UUID / JSON, keys only, CSV in UTC with ids); 2FA events not audited | Audit | Admin | Minor | UX / security | 1/1 | M | 088 |
| QA-042 | Retention card says "job runs every 30 minutes" when the job is off; preview gives counts, not names | Settings → retention | Admin | Minor | copy / UX | 1/1 | S | 109 |
| QA-043 | Privacy page: no "Withdrawal" kind, lowercase kind codes, ERASE asked before refusing a joined person, ZIP JSON not readable | Privacy | HR | Minor | UX / missing | 1/1 | M | 083–087 |
| QA-044 | Token prefix change mid-day continues the numbering (D-025 → SB-026) | Settings → Company | Admin | Suggestion | UX | 1/1 | S | — |
| QA-045 | Change-password shares the per-address sign-in limit: 5th person in a minute gets "Too many attempts" | First sign-in | All | Minor | reliability | 1/1 | S | — |
| QA-046 | Exports: no reject reason / score / source columns; day summary has a blank first row and ISO dates | Exports | HR | Suggestion | UX | 1/1 | S | — |
| QA-047 | Reports silently cap the range at 1 year; day axis labels have no year | Reports | Manager | Minor | UX | 1/1 | S | 111 |
| QA-048 | A valid recovery code was refused right after 8 wrong authenticator codes | Sign-in (2FA) | All | Minor | bug | 1/1 (intermittent?) | S | 100 |
| QA-049 | WCAG contrast failures (status chip, step labels, "No photo", board links) | Candidates, Intake, Pool, Drive | All | Minor | accessibility | 1/1 | S | — |
| QA-050 | Candidates page at 1366×768 shows no candidate above the fold; header truncates names even at 1920 | Candidates, header | HR, Admin | Minor | visual | 1/1 | S | 001, 094-1920 |
| QA-051 | Account-menu button's accessible name does not contain its visible text | Header | All | Minor | accessibility | 1/1 | S | — |
| QA-052 | "Locked" message reveals that an email belongs to a staff account | Sign-in | — | Minor | security | 1/1 | S | 116 |
| QA-053 | `/api/health` (no sign-in) shows version and exact free bytes | Health | — | Suggestion | security | 1/1 | S | — |
| QA-054 | Consent recorded after the visit is stored with a language (English) nobody chose | Profile → Consent | HR | Cosmetic | data | 1/1 | S | 067 |

### 2.2 Finding details (grouped so one fix can close several)

#### Group A — One person, one visit per day (QA-001, QA-002, QA-003, QA-004) — fix together, M

- **QA-001** Steps: HR registers 9876543210 for Medical Coder (token D-013) → New candidate → same mobile → the yellow box
  says "Already registered today: token D-013 … Continue only for a different position" → Continue → same position →
  Save. Expected: refused (or a different position required). Actual: token D-025 for the same position. Re-test:
  9811111111, AR Caller, D-015 then SB-030. Root cause (code read in Part 4): `POST /api/intake` upserts the candidate by
  mobile and inserts a visit; no rule or index on (tenant, candidate, job, token date); the check lives only in
  `intake-wizard.tsx:409`.
- **QA-002** Steps: two HR windows, same new mobile, different names ("Race One" / "Race Two"), Save pressed in both at
  the same moment. Expected: one visit, the second desk told "just registered by another desk". Actual: D-023 and
  D-024, one candidate with two visits, name "Race Two" for both (the first name lost). Re-test: Race Three / Four →
  SB-028, SB-029. Cause: `onConflictDoUpdate` on (tenant, mobile) in `src/app/api/intake/route.ts:185`.
- **QA-003** Steps: after QA-001, mark the duplicate D-025 "No-show", then open the profile. Expected: Selected D-013
  still offerable. Actual: header "No show", summary "Didn't finish — No show", no Offer box; Joining soon "Selected, no
  offer recorded"; quick-look also shows "Didn't finish". The selected visit can't get an offer.
- **QA-004** "  Rahul   Kumar  " is saved as "Rahul   Kumar" (outer spaces trimmed, inner kept; visible in the Excel day
  export).
- **Suggested fix:** in the intake transaction lock the mobile (advisory lock or `select … for update` on the candidate
  row) and refuse a second open visit for the same job on the same IST day (partial unique index on applications
  `(tenant_id, candidate_id, job_id, token_date)`), answering 409 "Already registered today as D-013"; when the
  candidate row appeared between lookup and save, ask HR to re-check rather than overwrite. Derive the profile status
  and the offer box per visit (offer box on any Selected visit), not from "latest registered". Collapse whitespace in
  names (`replace(/\s+/g, " ")`) in `intake.ts`.

#### Group B — Candidate-facing consent and notice (QA-005, QA-006, QA-007, QA-008, QA-054)

- **QA-005 (Major, S–M)** Steps: intake → Details → "The candidate can see the screen" → tap the notice text → press "/" →
  type "Sample" (or "Venkata") → ↓ → Enter. Expected: nothing outside the notice reacts. Actual: the hidden header
  quick-look opens another candidate's profile with HR-only data; the intake is abandoned (a browser "Leave site?" prompt
  appeared in run 2 and was accepted). Tab from "I do not agree" also walks into the HR menu, quick-look, company and
  account menu. Cause: the consent step is a `fixed inset-0 z-50` overlay (`intake-wizard.tsx:518`) over a header that
  stays focusable, with the global "/" shortcut active. Fix: make everything outside the overlay `inert` (and
  `aria-modal`), or render consent without the staff header; turn off the "/" shortcut while consent is shown.
- **QA-006 (Major, S + legal review)** The starting notice (`draft-2026-11-10`, still in use until an admin publishes):
  "They stay on our office computer" (wrong on the AWS / S3 install), "Notice draft-2026-11-10" printed under the
  buttons for the candidate, "photos of your CV pages" (CVs are also uploaded files), and no mention that ticking the
  talent-pool box keeps data 24 months (the profile then says "Kept (talent-pool consent until 02 Dec 2028)"). Fix:
  neutral storage wording, a `{poolMonths}` placeholder in the talent-pool sentence, hide or humanise the version label,
  ship with the contact placeholder filled at install. Needs the legal and Hindi review already listed in PROGRESS.
- **QA-007 (Major, M)** Steps: Settings → retention: photos 180 → 200 → Settings → Privacy notice: published v2 now says
  "200 days"; data 365 → 400 → "400 days" (restored afterwards). Expected: a published version never changes. Actual: the
  placeholders `{photoDays} {dataDays}` are filled at display time (`src/lib/notice.ts:82`), so the text earlier
  candidates agreed to is rewritten, while `consents` store only the version. Fix: store the rendered EN / HI text (or
  the numbers) in `privacy_notices` at publish time; when retention changes, prompt the admin to publish a new version.
- **QA-008 (Minor, S)** Publish shows "Publish this draft?" before telling you the contact is missing; publishing after an
  English-only edit leaves the Hindi still saying "ऑफ़िस के कंप्यूटर" with no warning; `{company}'s HR team` reads
  "Simplen Billing Demo Pvt. Ltd. — QA's HR team" (use "The HR team of {company}").
- **QA-054 (Cosmetic)** Consent recorded later by phone is shown with Language "English".

#### Group C — Intake ease and messages (QA-009 … QA-019)

- **QA-009** Half-typed intake (mobile, all details, consent) is lost when HR clicks a header link or uses the quick-look;
  going back shows an empty wizard (021). The browser "leave?" prompt only fires on reload / close. Fix: keep the wizard
  state in `sessionStorage` per tab, and confirm in-app navigation while dirty. M.
- **QA-010** Typing a mobile as soon as "+ New candidate" starts loading: "9877777774" became "877777774" in 3 of 3 runs;
  fine once the page has loaded. Fix: avoid the input re-mounting / resetting on hydration. S.
- **QA-011** A text file named `fake.pdf` is listed as a CV, and Save then fails with "CV file 1 must be PDF or
  VND.OPENXMLFORMATS-OFFICEDOCUMENT.WORDPROCESSINGML.DOCUMENT or JPEG or PNG or WEBP." Fix: check magic bytes when the file
  is added and say "fake.pdf is not a real PDF". S.
- **QA-012** Under-18 (DOB 2010) is stopped only by Chrome's bubble "Value must be 02-12-2008 or earlier"; the
  corrections form says "Candidate must be at least 18 years old". Use the clear message at intake too. S.
- **QA-013** After an invalid submit focus stays on "Next: consent"; required errors are red text with `aria-describedby`
  (good) but range errors are browser bubbles (one at a time). Use `noValidate` + own messages + focus the first invalid
  field. S.
- **QA-014** "Check and save" shows 5 fields; DOB, CTC, notice, shift answers can't be checked without going back. S.
- **QA-015** Token screen: English only, no print / no WhatsApp-free slip; a candidate who looks away has 30 s. Add Hindi
  line and an optional print (browser print of a small slip). M.
- **QA-016** Mobile 9000000017, rejected 30 Nov for "Notice period too long": red "Cooldown: rejected recently … Check
  with the hiring manager" — but Rediscovery wants these people back. Apply cooldown to skill categories only. S.
- **QA-017** A returning candidate's "How did they hear about us?" is blank and required each visit. Add "Returning /
  called back by HR" to the sample sources or pre-select it when a call-back / push contact exists. S.
- **QA-018** Tab stops on every position radio; use roving tabindex (one stop, arrows move). S.
- **QA-019** RCM HR usually records current employer + designation, an alternate mobile and the locality (Dwarka
  sector). Consider optional fields. M.

#### Group D — Drive day, TV, interviews (QA-020 … QA-028)

- **QA-020** After End of day: "Selected 1 · Rejected 9 · On hold 1 · No show 1 · Walked away 1" (13) under "Done today
  (15)"; the offer-declined and joined visits are missing on screen (the day Excel has them). S.
- **QA-021** The TV keeps "Now calling D-022 → Room 3" after that interview ended and after End of day. With the server
  stopped for 25 s the TV, board and interviewer pages showed Chrome's "This site can't be reached" (the lobby sees a
  browser error), then came back by themselves within 30 s of the restart (good). Fix: clear "now calling" when the
  room frees / day closes; on errors keep the last screen with a small "reconnecting" note instead of reloading. M.
- **QA-022** Admin deactivates Anjali (Room 2) mid-drive: Room 2 stays "Available · Anjali Gupta · Assign next". Close or
  mark the panel away when its interviewer is deactivated. S.
- **QA-023** End of day closes all panels; "Reopen drive" brings back the day but Panels (0); interviewers see "You are
  not on a panel today". Reopen should restore the panels. S.
- **QA-024** At 1366×768 the waiting list starts below panels and the add-panel form; collapse the form when panels exist. S.
- **QA-025** "D-013 · Rahul Kumar" / "D-015 · Rahul Kumar" in the manual-pick list; add the position. S.
- **QA-026** After "Submit and free the panel" the interviewer only sees "Waiting for HR to send the next candidate" (no
  "D-001 rejected — saved"); "Choose Pass, Hold or Reject." stays after choosing; the cost box says "(optional, HR only)"
  on the interviewer's own screen. S.
- **QA-027** Sample scorecard criteria are all optional; an interviewer can Pass / Reject without scores, and then
  suggestions say "no interview scores". Recommend marking at least one criterion required per round in the setup
  checklist. S.
- **QA-028** 10,000 candidates: drive board full load 1.7–1.85 s, Joining soon 1.6 s (target < 1 s). The board re-reads
  on every live ping, so all screens pay this. Profile the board's cooldown / duplicate look-ups. M.

#### Group E — Offers and joining (QA-029 … QA-031)

- **QA-029** Offer "Offered", joining date 11 Jan 2027 → "Mark joined" with 02 Dec 2026 → accepted after a native
  confirm; the employee record can't be undone. Require "Accepted" (or ask) and warn when joined is before the planned
  date. S.
- **QA-030** "Why did they decline?" lists Knowledge / skills, Typing / voice test, Attitude…; with Cost chosen and asked
  3.3 < offered 3.4 LPA (−3 %), the profile suggests "Good but high cost". Offer only non-skill / neutral categories, and
  require gap > 0 for the cost suggestion. S.
- **QA-031** Joining soon: "Offer offered at 3.4 LPA" → "Offered 3.4 LPA". S.

#### Group F — Rediscovery (QA-032 … QA-036)

- **QA-032** Manager task "everyone we rejected for cost who scored well": Rediscovery ▾ → Suggestions (2 clicks) shows
  them, but mixed with near-miss cards and each person twice (one card per suggested tag), with no filter; Pool only has
  people already tagged (1 person); Candidates has no reason / category / score filters; Reports → "Why we didn't hire
  — Cost 5" can't be clicked. Add a category + score filter to Candidates (or a "Cost rejections" view), group
  suggestions per person, link report counts to filtered lists. M.
- **QA-033** All six ranking weights set to 0 → 200 "Saved." Require a total > 0. S.
- **QA-034** Bulk list rows end in a bare "93 / 90 / 88" (score of 100, unlabelled); "List built 02 Dec 2026" is shown
  before any list is built; "Save push" saved at once as "AR Caller (demo) — Dec 2026" without asking for a name. S.
- **QA-035** Call-backs "Due now" lists Sample candidate 18, who is in the building today (D-020); after "Withdraw
  consent" the removed call-back still shows "Call-back set." and the form is offered again; "Mark contacted" defaults to
  How = Other, Purpose = Other. S.
- **QA-036** "Mark Do not contact" applies at once with no confirm; only an admin can undo. Add a confirm. S.

#### Group G — Admin, settings, audit, privacy (QA-037 … QA-048, QA-052, QA-053)

- **QA-037** Settings tab order (Jobs, Lists, Notice, Company, Rediscovery, Security) differs from the docs' order
  (Company first); "Jobs, rounds & retention" is one page with ~25 Save buttons; Lists has 99 "Sample" marks, each
  cleared by its own Save. Add a "Confirm all items in this list" button and a setup checklist card on the admin home. M.
- **QA-038** Changing a staff member's role (e.g. Interviewer → Manager, or → Admin) happens on select change with no
  confirm and no on-screen message (it is audited as `user.role_change`). Add confirm for every change and a message. S.
- **QA-039 (Major)** "Correct details" has only Full name, Mobile, Email, City, Date of birth (+ other offer). A rights
  request to correct experience, CTC, education, notice period, certifications, software, languages or skills cannot be
  done from the profile (Privacy → Correction says "open the profile and use Correct details"). Extend the correction form
  to every intake field, through the shared intake rules. M.
- **QA-040** HR opening `/dashboard/settings` lands on New candidate; an interviewer opening any HR page lands on
  Interview; the TV lands on /tv — no "You don't have access to that page" message. S.
- **QA-041** Audit viewer: Record = raw UUID, Details = raw JSON, no link to the record; `settings.update` lists keys only
  (no old → new values, which are not personal data); CSV export is UTC with actor ids while the screen is IST with
  names; wrong 2FA codes and 2FA enable are not audited. M.
- **QA-042** Retention card: "The job runs every 30 minutes" even with the job turned off on this server; "Automatic
  deletion in the next 7 days: 0 photos and 1 candidate" gives no names. S.
- **QA-043** Privacy: kinds are Access / Correction / Erasure / Grievance (no Withdrawal, which PROGRESS lists); requests
  show "access", "erasure" in lowercase; "Erase now" on a joined employee asks to type ERASE and only then refuses; the
  access ZIP's `data.json` has internal UUIDs, enum codes (`in_progress`) and UTC times — hard for a candidate to read.
  M.
- **QA-044** Prefix changed D → SB at 9:37 pm: the next token was SB-026 (same day). Apply a new prefix from the next day
  or say so. S.
- **QA-045** Five people changing their temporary password from one PC within a minute: the 5th got "Too many attempts.
  Wait a minute" (shared per-address limit with sign-in). On AWS the whole office shares one public address. Count
  change-password separately or raise the limit for signed-in users. S.
- **QA-046** Candidate export has no reject reason, category, average score or source; the day export's Summary starts
  with a blank label row and shows "2026-12-02" (ISO) instead of "02 Dec 2026". S.
- **QA-047** Reports "From 01 Dec 2024" silently shows "02 Dec 2025 – 02 Dec 2026"; the walk-ins chart labels both ends
  "02/12". Say "Reports cover up to 1 year" and add the year to labels. S.
- **QA-048** After 1 + 7 wrong authenticator codes, a valid unused recovery code was refused ("not right or already
  used"); a second recovery code worked on a fresh sign-in. Possibly the plugin's 10-try lockout or the 10/min limit;
  the message should say "too many tries, wait" instead. Not re-tested (would burn more codes). S.
- **QA-052** Wrong passwords say "Wrong email or password." (good) but the 6th says "This account is locked…" which
  confirms the email is a staff account. Accept as a trade-off or keep the generic text and show the lock reason only
  after a correct password. S.
- **QA-053** `/api/health` without sign-in returns version, storage driver and exact free bytes. Fine on the LAN; on AWS
  consider a minimal public answer and the detail only for admins / the load balancer. S.

#### Group H — Visual and accessibility (QA-049 … QA-051)

- **QA-049** axe-core (WCAG 2.1 AA): white on emerald-600 status chip 3.65:1; "No photo" placeholder 4.34:1 (list,
  profile) and 2.4:1 (pool); intake stepper's upcoming steps 2.51:1; drive-board "Done today" names are links that differ
  from text by colour only (2.02:1). Login, bulk, reports, TV, privacy and call-backs had no violations. S.
- **QA-050** At 1366×768 the Candidates page's first screen is the call-back banner, the admin's Server status card and
  the filters — no candidate row visible; header truncates "Demo compan…", "Demo a…", and still "Simple…", "Priya
  Sharm…" at 1920 with free space. Collapse filters / status card, let the header use available width. S.
- **QA-051** Account-menu button: visible text "Priya Sharma (HR) HR" but accessible name "…: account menu"
  (label-content-name-mismatch) on every page. S.

---

## 3. Persona notes (Part 1)

### 3.1 New HR executive, day one (Priya)

| Step | What happened | Automation time | Human estimate | Confusion / hesitation |
|---|---|---|---|---|
| First sign-in | Temporary password → forced "Choose a new password"; mismatch, same-as-old, wrong temporary all explained clearly | 1.2 s | 1 min | None |
| Mobile | Focus already in the box; Enter = Find; "New candidate. No earlier visits" | 1.6 s | 10 s | First digit lost if typed while loading (QA-010) |
| Details | 11 required answers (position, name, DOB, city, education, years, months, notice, source, night shift, voice) + optional | 1.3 s | 1.5–2.5 min | Required fields not marked (only optional ones say "optional"); night/voice errors appear only after Next; under-18 message is a browser bubble (QA-012) |
| Consent | Clear "turn the screen" step; Hindi toggle; "I do not agree" path is polite and safe | 1.9 s | 30–60 s | Candidate can wander into HR screens (QA-005) |
| CV | Drag-drop / choose / photograph; 8 MB limit message clear | — | 15–30 s or Skip | Fake PDF only refused at Save (QA-011) |
| Photo | Fake webcam listed (2 devices + "Browser default"); **the fake webcam dropped after ~30 s idle** ("The webcam was disconnected" → "No webcam found"); "Upload a photo file instead" worked | — | 15 s | "Next: save" is disabled without a photo, with no hint why |
| Save → token | Big D-013, "This screen clears in 28 s" | 2.6 s | 5 s | Only 5 fields reviewed (QA-014) |

**Could a new HR register a walk-in without help? Yes.** Estimated 3–4 minutes per new walk-in typed by hand, about
1.5–2 minutes for a returning one (details pre-filled; source must be chosen again).

### 3.2 Interviewer (Rahul Verma, Room 1)

Signed in → lands on Interview; "You are not on a panel today. Ask HR to add you" until HR adds a panel, then the
screen switched live to "HR screen · Available". When HR pressed Assign next, the candidate, CV, RCM details, HR notes
and the 1–5 scorecard appeared within ~1.5 s. Empty submit → "Choose Pass, Hold or Reject." Reject needs a reason; the
category shows; for cost, the expected CTC is prefilled. **Obvious what to do: yes.** Gaps: no confirmation after
submit, can't call the next person themself, scores optional (QA-026, QA-027). Interviewers could not open candidates
they were not assigned (page 404, API 404, file 404).

### 3.3 Manager (Sunita) — "everyone we rejected for cost who scored well"

Shortest path found: Rediscovery ▾ → Suggestions = **2 clicks**, then reading cards: each person appears twice (Good but
high cost + Near-miss) and other near-misses are mixed in; no filter. Pool shows only people already tagged (1). Reports
→ Rediscovery shows "Cost / salary expectation 5" and a cost gap (+32 %, 1 budget missing) but no names. Candidates
filters have Status = Rejected but no reason, category or score. **A non-technical manager can get there, but only by
reading through Suggestions** (QA-032).

### 3.4 Admin first-time setup

Order an admin would naturally follow: Company → Lists → Jobs / rounds / reasons → Retention → Notice → Rediscovery →
Staff → 2FA. The app's order differs (Settings tabs start with Jobs; Staff and Audit are separate menu items; 2FA is in the
account menu). Nothing required is hidden, but it is long: 99 "Sample" marks in Lists (each its own Save), one long
page for jobs, stages, reasons, average time and retention, 6 sections in Rediscovery, plus a notice that must be
published with a contact. Staff creation was quick (≈0.4 s per person; duplicate email → "Someone already uses this
email."; whitespace name → "Enter a name"). Logo: SVG refused, PNG accepted; token prefix "AB-1" refused; lowercase "sb"
saved as SB. **Is the order obvious? Partly — a setup checklist would help (QA-037).**

### 3.5 Candidate on the consent screen

English: short, plain, respectful; the Aadhaar sentence is reassuring; big checkboxes and buttons; "I agree, continue"
is below the fold at 1366×768 (one scroll). Hindi: reads naturally to a non-native reviewer, uses common loanwords
(सर्टिफ़िकेशन, स्किल्स, टैलेंट पूल) — **needs a native speaker's check**. "I do not agree" → "कोई बात नहीं। कृपया स्क्रीन वापस
HR की ओर घुमा दें।" and nothing is saved — good. Problems: the candidate can reach HR data (QA-005); the text shows
"Notice draft-2026-11-10" and misses the 24-month talent-pool period (QA-006).

---

## 4. Scenario results (Part 3)

### 4.1 Full drive day (demo tenant, 02 Dec 2026)

| Step | Result |
|---|---|
| 3 panels (2 × HR screen, 1 × Ops round); empty room refused; same interviewer in two rooms refused ("already sits in Room 2") | PASS |
| 15+ walk-ins: new, returning, cooldown (13, 17, 20), do-not-rehire (15, red HR-only box), on-hold returning (18), same name (two Rahul Kumar, told apart by mobile + city), Hindi name, 64-character name, exactly 18 today, under 18 (refused) | PASS (with QA-012, QA-016) |
| Duplicate mobile same day | **FAIL** (QA-001, QA-003) |
| Two HR desks, same mobile, same moment | **FAIL** (QA-002) |
| Assign next, manual pick, back to waiting (confirm), no-show (confirm), walked away (confirm) | PASS |
| Interviewer screens update live; TV "Now calling D-001 → Room 1", previous calls, waiting count; no names / photos on TV | PASS (QA-021) |
| Passes, rejects in every category (cost with figures, communication, typing, knowledge, notice, shift, seat filled), hold | PASS |
| Final selection → offer (risk hint "Other offer in hand: Omega Healthcare, 4.8 LPA") → joined | PASS (QA-029) |
| Offer declined with cost category | PASS (QA-030) |
| Board, TV, profiles, summary cards, suggestions agree | PASS except Rahul (QA-003) and the end-of-day summary (QA-020) |
| Reports vs rows: walk-ins 30, unique 26, selected 4, rejected 13, no-show 1, busiest day 25, HR screen 13 — all matched hand counts | PASS |
| End of day, day Excel export (24 → 26 rows after erasure and later walk-ins) | PASS (QA-020, QA-023) |

### 4.2 A month later (dates shifted in the demo tenant only)

| Step | Result |
|---|---|
| Call-backs due today, Done (with outcome) and Snooze forms | PASS (QA-035) |
| Bulk hiring: 10 AR callers at 4.5 LPA → 5 people, each with a "why"; always-left-out counts (DNR 1, DNC 1, joined 1, active visit 2) | PASS (QA-034) |
| Save as push, set status Interested (progress updates), contact from the push | PASS |
| Contact with cooling: "Contacted 12 days ago by Priya Sharma (HR) — contact again?" | PASS |
| Consent recorded after the visit (in pool until 02 Dec 2028), withdrawn (deletion date back to 02 Dec 2027) | PASS (QA-035, QA-054) |
| Do not contact by HR, cleared by admin with a required note | PASS (QA-036) |
| Rights requests: unknown mobile refused, access ZIP (data.json + photo + CV), correction, erasure (typed ERASE; files 404 afterwards), joined employee refused | PASS (QA-039, QA-043) |
| Retention preview after shifting one candidate's dates: "0 photos and 1 candidate" | PASS (QA-042) |

### 4.3 Admin day

| Step | Result |
|---|---|
| Add 7 staff, forced password change, duplicate email, whitespace name | PASS |
| Deactivate (signed out at once), role change, reset 2FA (signed out, 2FA off), lockout after 5 wrong passwords + admin Unlock | PASS (QA-022, QA-038) |
| 2FA enrol (wrong code refused, 10 recovery codes), sign in with code, recovery code | PASS (QA-048) |
| Company name, short name, prefix, address, logo (SVG refused) | PASS (QA-044) |
| Lists add / duplicate / blank | PASS |
| Publish a new notice version (contact required) | PASS (QA-007, QA-008) |
| Retention limits (photo < 30 refused, photo > data refused) | PASS |
| Audit log filters + CSV export; every action above appeared (ids only) | PASS (QA-041) |
| Rediscovery settings limits (score 6 refused) | PASS (QA-033) |

### 4.4 Failure moments

| Step | Result |
|---|---|
| Session expired at Save → "Your session ended. Sign in again in a new tab, then come back here and press Save." → signed in in a new tab → Save → SB-026 | PASS |
| Server killed at Save → "The server did not answer. Press Save again. The candidate will not be registered twice." → server restarted → Save → SB-027, one visit | PASS |
| Server down 25 s while board / TV / interview open → Chrome error page, then back by themselves | PASS with QA-021 |
| Database stopped briefly | **Not verified** — stopping the permanent PostgreSQL service needs admin rights (asked not to change system settings); PROGRESS records it was tested on a scratch cluster in Phase 3.5 / 5 |
| Slow 3G (400 ms, 400 kbps): dashboard 1.0 s, intake 1.1 s, lookup 0.9 s, drive 1.1 s, reports 0.9 s (assets cached) | PASS |
| Two HR saving the same mobile | **FAIL** (QA-002) |
| Browser closed on the token screen | PASS (the visit is saved before the token is shown; the token is on the board) |

---

## 5. "Missed out" list (ranked by how much Simplen HR would care)

1. **Full correction of candidate details** (QA-039) — needed for rights requests and everyday typos.
2. **One visit per person per day per job** enforced by the server (QA-001/002/003).
3. **A direct "cost rejections with good scores" view / Candidates filters by reject reason, category and score**, and
   report drill-downs (QA-032).
4. **Token slip** (print) and a Hindi line on the token screen (QA-015).
5. **Admin setup checklist** and "confirm all" for sample lists (QA-037).
6. **Intake draft that survives navigation** (QA-009).
7. **"Withdrawal" request kind** in Privacy (promised in PROGRESS Phase 3) (QA-043).
8. **Current employer / designation, alternate mobile, locality** at intake (QA-019).
9. **Readable audit** (links, old → new values, IST in CSV) (QA-041).
10. **Exports with reject reason / score / source** (QA-046).
11. Interviewer "call next" and a saved confirmation (QA-026).
12. Already listed as Phase 4 in PROGRESS (not counted as gaps): QR self-fill, CV auto-fill, "uploaded, not live" photo
    flag, duplicate merge.

Promised in docs and **working**: quick-look (typos, Hindi, 4 digits, same name with mobile + city), summary card,
tags + suggestions with reasons, do-not-rehire warning at lookup, cooling warning, call-backs, consent after the visit,
pool filters, bulk ranking with "why", pushes, joining-risk hints, reports incl. Rediscovery, exports logged, 2FA,
lockout, deletion-job preview, erasure, access ZIP, 30-day TV session, live updates with reconnect.

---

## 6. Coverage summary

Full table: `qa/coverage.csv` (50 rows: page / control group → controls → roles → result).

- **Pages tested:** 31 of 31 UI-reachable routes (login, account password + security, intake (all 7 steps), Candidates,
  profile, Drive, Interview, TV, Reports, Privacy, Audit, Staff, Settings × 6 tabs, Pool, Bulk, Pushes + push page,
  Suggestions, Call-backs, Joining soon, 404 page), plus the access matrix of every page for HR, interviewer, manager
  and TV, and 16 APIs for 4 roles + signed out.
- **Controls:** every button / select / filter on the pages above was used at least once except those listed below;
  forms tried with empty submit, wrong formats, limits, Hindi, spaces, double-click (Save sent once), Enter, Tab, Esc.
- **Not reached / not exercised:**
  - `/not-allowed` page and saving the **IP allow-list** (not switched on, to avoid locking the dev PC out);
  - "📷 Photograph a paper CV with the webcam" and the live webcam capture (the fake webcam disconnected; the upload
    path was used) — see "Needs a human";
  - "Sign out everywhere" (self), "Reset password" (admin) clicked only to read the confirm text — not completed;
  - Settings → Stages: reorder / add stage / criteria edit, and Average interview time save (viewed only, to keep the
    demo flow stable);
  - Pool sort variations and every Pool filter one by one (5 of 15 filters used); push status values other than
    Interested; Snooze / Done saved (forms opened only);
  - Two tabs editing the same profile at once (not done);
  - Database stopped (needs admin).

---

## 7. Needs a human

- **Real webcam** at the HR desk over HTTPS: live preview, oval guide, "Take photo", picker with two real cameras,
  unplugging mid-capture, paper-CV A4 outline, Chrome's camera permission prompt. (The fake webcam stopped after ~30 s idle
  in this run — the known flake in PROGRESS; the upload fallback worked every time.)
- **Office network:** other PCs reaching `https://simplen.hirefolios.in`, certificate trust, Private-network firewall,
  allow-list from the real office address.
- **Lobby TV** on the real TV: readability at distance, full screen (F11), chime volume, 30-day session.
- **Printer** (if a token slip is added) — not applicable today.
- **Native Hindi review:** consent notice, "I do not agree" screen, WhatsApp templates.
- **Legal review** of the notice (storage wording, 24-month pool period, contact, retention numbers) and of the 90-day
  rights-request answer time.
- **Real HR timing:** a person registering 10 walk-ins to replace the estimates in section 3.1.
- **Database outage** on the office PC (needs admin rights).

---

## 8. Recommended fix order

**Before the HR demo (≈1 day):**
QA-005 (consent screen inert), QA-001 + QA-002 + QA-003 (one visit per day, per-visit offer box), QA-012 (under-18
message), QA-011 (file check), QA-020 (end-of-day numbers).

**Before go-live (≈2–3 days):**
QA-006 + QA-007 + QA-008 (notice wording, freeze at publish; then legal + Hindi review and publish), QA-039 (full
corrections), QA-009 (intake draft), QA-016 (cooldown only for skill reasons), QA-022 + QA-023 (panels), QA-029 + QA-030
(offer rules), QA-033, QA-036, QA-038 (confirms), QA-043 (withdrawal kind), QA-045 (password-change limit), QA-049 +
QA-051 (contrast, names), QA-021 (TV), QA-032 (cost view for managers), QA-037 (setup checklist).

**Can wait:**
QA-010, QA-013, QA-014, QA-015, QA-017–QA-019, QA-024–QA-028, QA-031, QA-034, QA-035, QA-040–QA-042, QA-044, QA-046–QA-048,
QA-050, QA-052–QA-054.

---

## Fix log (Phase 6, December 2026)

Status: **fixed** · **partly** (what is left is said) · **deferred** (reason). "Before / after" are screenshot names:
before = `qa/screenshots/` (the review), after = `qa/screenshots/fixes/` (both gitignored). Every fix was re-tested by
repeating the reviewer's steps in a headed Chrome with the same role(s), in the demo tenant or a throwaway tenant.

### Group A — before the HR demo

| QA ID | Status | What changed | How re-tested (before → after) |
|---|---|---|---|
| QA-005 | fixed | Consent is a separate candidate-only screen (`CandidateSurface`, portal into `<body>`): everything else on the page is `inert`, "/" and Esc are swallowed, the quick-look renders nothing inside it, "Back to HR" needs a confirmed click. `src/lib/candidate-facing.test.ts` fails if the consent screen or the lobby TV ever imports staff-only components | Reviewer steps ("/", type, ↓, Enter; Tab ×14; click on the header area): stays on the notice, Tab cycles inside it. `e2e/qa-fixes.spec.ts` QA-005. 019/019b/020/112 → A1-QA005-after-slash-enter, A1-QA005-consent-1366/1024/1920, A1-QA005-back-to-hr-confirm |
| QA-001 | fixed | Server rule: one visit per person per position per IST day (Settings → Rediscovery → Intake, on by default). A second one needs a reason, kept on the visit (`applications.second_visit_reason`, migration 0008) and flagged in the audit (`secondVisit: true`, no free text) | Same mobile + position again → "Already registered today for this position: token D-013, by … at …", nothing saved; "Save a second visit" with a reason works. Smoke (3 new checks), e2e QA-001. 040 → A2-QA001-same-day-refused |
| QA-002 | fixed | Intake takes a per-mobile advisory lock (`pg_advisory_xact_lock`) and sends the candidate the lookup found; if another desk saved the mobile meanwhile the save is refused with "Already registered by <HR> at <time> (token …) — open their record / find again". A double-tapped Save still gets the same token | Two desks, same new mobile, Save at the same moment: one token, one "Already registered by Neha HR Two at … (token D-013)", one candidate and one visit, the winner's name kept. e2e QA-002 (twice), smoke. 038/039 → A2-QA002-race-desk1/2 |
| QA-003 | fixed | "The visit that describes the person now" = `primaryFirst()` (summary.ts) and its SQL twin `PRIMARY_VISIT_ORDER` (candidate list): a Selected visit with an open offer comes first, and a no-show / walk-away never hides another visit of the same day. Profile header, summary card, quick-look line and list status use it; the offer box shows on every Selected / declined visit, Resume on every on-hold visit | Second visit (with reason) marked no-show on the board: profile still "Selected", offer box present, list "Selected". Unit tests (4), e2e QA-003. 060 → A2-QA003-profile-selected-kept. Dry run for old data: 0 same-day duplicates in the dev database, so no backfill was needed |
| QA-004 | fixed | Names: inner spaces collapsed ("Rahul   Kumar" → "Rahul Kumar") at intake and in corrections | Unit test |
| QA-011 | fixed | CV files are checked by their first bytes when added: "fake.pdf is not a real PDF file (its contents don't match its name)…"; the server message names the file and uses plain type names | Reviewer steps (text file named .pdf): refused at once. Unit test. 030 → A3-QA011-fake-pdf-refused |
| QA-012 | fixed | Under 18: "Under 18: this candidate can't be registered. Check the date of birth with them." next to the field (same rule in corrections) | DOB 2010: message shown, cursor on the field. Unit test. 037 → A3-QA012-under18-message |
| QA-013 | fixed | Details form: `noValidate` (no browser bubbles), the cursor moves to the first field to fix | Empty Next: focus on the position choice; under-18: focus on DOB |
| QA-018 | fixed | Position and Yes/No answers are one Tab stop each; arrow keys move and choose | Keyboard run |
| QA-020 | fixed | One source of truth `dayTotals()` (src/lib/reports.ts) for the board's end-of-day summary and the day Excel, with Reports' meaning of "Selected" (selected + joined + offer declined); every outcome has a bucket and the buckets add up to the walk-ins | Day with selected, joined, offer declined, no-show, 9 waiting: board, day Excel and Reports all "14 walk-ins, 4 selected", buckets 9+2+1+1+1 = 14. Unit test, e2e drive spec. 107 → A4-QA020-end-of-day-summary |
| QA-033 | fixed | All-zero ranking weights refused ("At least one ranking weight must be above 0…") | Unit test |
| QA-046 (part) | partly (completed in Group C) | Day Excel: real header row ("Day", "02 Dec 2026"), labels as on the board. **Left after Group A:** the candidate export still had no reject reason, reject category, average interview score or source column. Group C added all four, so nothing of QA-046 is left | Excel read back |

### Group B — before go-live

| QA ID | Result | What changed | How re-tested (screenshots in qa/screenshots/fixes/) |
|---|---|---|---|
| QA-007 | fixed | `privacy_notices.rendered` (migration 0009): the EN + HI text with every placeholder filled, frozen when a version is published (or, for a version published before this, the first time it is shown; written once). Intake shows only that text; consents keep `notice_id`. When the company name, a retention period or the talent-pool period no longer match the text in use, Settings shows "publish an updated privacy notice?" (top of every Settings tab and beside "Save periods") | Reviewer steps, demo tenant: photos 180 → 200 days: the consent text (English and Hindi) is byte-identical and still says 180; the prompt appears; back to 180 → prompt gone. e2e QA-007 (byte-identical both languages + stored text), unit tests. QA-007-consent-before / -after, QA-007-settings-banner |
| QA-006 | fixed (wording: legal + native Hindi review still needed) | New starting text (version `starting-2026-12`): "stored securely on systems {company} uses for recruitment" (true on the office PC and on AWS), "your CV (files or photos of its pages)", talent-pool keep period via a new `{poolMonths}` placeholder, the contact sentence built in (the HR desk until a person is named). The November text stays word for word as `NOTICE_TEXTS_2026_11_10` (what early consents saw); tenants still on it keep it until they publish. A first draft while the starting text is in use starts from the new text. The candidate sees "Version effective <date>", never the internal id | Demo: new draft shows the new wording; consent label "Version effective 02 Dec 2026". e2e settings-data (label, no internal id), unit tests (24 months EN/HI, no "office computer", contact filled). QA-006-draft-new-wording |
| QA-008 | fixed | "The HR team of {company}"; a missing contact person is listed under "Before publishing" (Publish disabled) instead of after the confirmation; publishing with only one language edited says "Only the English text was changed. Candidates reading हिन्दी still see the old wording." (compared with what the draft started from, key-order safe) | Demo: English-only edit, saved, reloaded, Publish → warning shown; draft discarded. Unit test. QA-008-publish-one-language |
| QA-039 | fixed | "Correct details" is the intake form itself: every field (identity, mobile, education, experience, CTC, notice, languages, certifications, software, specialties, shift / voice, typing, skills), source and notes of the visit that describes the person now, the other offer. Same rules (`makeCorrection`), only what changed is written; values the record already has stay valid after their list item is retired (`withValues`). Audit `candidate.correct` and the rights-request log ("correction", completed, "Corrected: <field names>") name fields only; an open correction request is completed instead of adding a new one | Demo: experience + skills corrected, request logged as completed. e2e QA-039 (12 fields through the UI, database values, audit and log without values, retired education still valid), unit tests. QA-039-correct-details-form, QA-039-saved, QA-039-privacy-log |
| QA-009 | fixed | What HR typed (mobile, lookup, details; never consent, CV or photo) is kept in this browser tab per staff member and offered back ("Not saved yet: … Restore / Discard"); cleared on save, cancel and token. Header links and the quick-look ask first while a candidate is half-typed | Demo: header link → "Leave this candidate?" → Leave → back → Restore brings the name back; Cancel → "Discard this candidate's details?". e2e QA-009. QA-009-leave-dialog, QA-009-restore-prompt, QA-009-discard-dialog |
| QA-029, QA-036, QA-038 (all confirmations) | fixed | Every browser `confirm()` / `prompt()` replaced by the app's own dialog (`askConfirm`: native `<dialog>` with showModal, labelled, focus kept inside, Esc / Cancel = no, page behind inert, the safe button has focus; ERASE typed inside it). New confirmations: role change (QA-038), Do not contact and clearing it (QA-036). The intake's Esc-back now really asks (N8) | Demo: role change → "Make Priya Sharma (HR) Manager?" → Cancel → role unchanged; Do not contact → dialog → Cancel; Esc on details → dialog → Stay keeps the values. e2e drive / phase3 / rediscovery / security / settings-data / intake / qa-fixes answer the app dialog. QA-038-role-change-dialog, QA-036-dnc-dialog, N8-esc-back-dialog |
| QA-049 | fixed | Joined / hired chips emerald-700; "No photo" and upcoming intake steps slate-600; drive-board "Done today" names underlined | axe-core WCAG 2.1 AA, 22 pages, 6 roles: 0 serious / critical (before: contrast on candidate list, profile, pool, intake, drive) |
| QA-051 | fixed | The account-menu button is named by its visible text ("<name> <role>, account menu"), no `aria-label` override | axe: no label-content-name-mismatch; e2e header checks the accessible name starts with the person's name |

New issues found while fixing Group B (written down before fixing):

| Issue | Severity | Cause | Fix | Re-test |
|---|---|---|---|---|
| N8 Esc-back on the intake never asked; the app dialog closed the moment it opened | Minor | the dialog opened inside the Esc keydown, and Chrome applied Esc's default (close) to it; the old test passed only because Playwright dismisses `confirm()` silently | `preventDefault()` before opening | e2e intake (dialog appears, Stay keeps values), demo |
| N6 keyboard-intake e2e "No webcam found" at the photo step (4 of 7 runs) | test environment | headless Chrome 158 drops its fake webcams for the rest of the process (`getUserMedia` OK, 0.13 s later `enumerateDevices` → 0 cameras); proven with a logging probe, 21 passes. A retry first added to camera.tsx was reverted (not an app cause) | e2e photo step uses the upload when the app says the webcam is gone, and logs it | full suite 58 passed |
| N9 / N10 test fixtures | test only | drive.spec read the seed tenant's notice version; qa-fixes cleanup order | own tenant's version; cleanup order | specs pass |

### Group C — quick wins and the remaining minor / cosmetic findings

| QA ID | Result | What changed | How re-tested |
|---|---|---|---|
| QA-032 | fixed | Candidates: "Why not hired" (reject category, on the same visit as the date range) and "Interview score from" (average of 5; the tenant's "strong" threshold offered first) filters. Reports: each "Why we didn't hire" category opens those candidates; "Rejected for cost with an interview score of 3.5 or more →". Suggestions: one card per person with every suggested tag in it | e2e qa-fixes QA-032 (Reports → category link → list; unknown category finds nobody); headed demo |
| QA-037 | fixed | Lists: "Confirm all in this list (n sample)" and "Save all changes (n)" (one transaction, same rules as one Save, audited `option_item.confirm_all` / `save_all` with counts). Admin home: "Setup: x of 7 done" checklist from real rows (company, open position, required score per round, lists, own notice, HR + interviewer accounts, rediscovery settings), one line until opened. Settings tabs in setup order (Company first) | e2e qa-fixes QA-037 (confirm all → 0 sample rows; two edits → "Saved 2 changes."; checklist) |
| QA-026 | fixed | After "Submit and free the panel": "D-001: Rejected — saved. The panel is free." The error message clears as soon as the form changes; the interviewer's cost box says "Cost details (optional)" | headed (interviewer) |
| QA-021 | fixed | Lobby TV: "Now calling" only while that candidate is still with the room, never after End of day. Live screens: while the stream is down they refresh only when the server answers (a failed refresh made the browser load the page itself, which is Chrome's error page); the TV shows a small "Reconnecting…" note, the board / interviewer badge "Reconnecting… the server is not answering" | headed: server stopped → screens keep the last view with "Reconnecting…", come back by themselves; e2e drive (TV now calling / previous) |
| QA-033 (C5) | fixed in Group A | All-zero ranking weights refused; each weight is range-checked | unit test |
| QA-010 | fixed | The mobile box is uncontrolled (React no longer wipes digits typed before the page finished loading), read on mount, kept in step with the state | headed |
| QA-014 | fixed | "Check and save" also shows date of birth, city, experience, CTC now / expected, notice period, night shift / voice | e2e intake |
| QA-015 | fixed (Hindi line: native review) | Token screen: a Hindi line, "Print token slip" (token, position, date; no name or mobile), "Keep 1 more minute" | headed |
| QA-016 | fixed | Cooldown warning only for skill rejections (a rejection without a category, from before categories, still counts) | e2e intake cooldown test |
| QA-017 | fixed | A returning candidate's "How did they hear about us?" is pre-filled from the last visit (if still in use); HR can change it | e2e intake (returning candidate) |
| QA-022 | fixed | Deactivating a staff member closes their open panels (a candidate in the room goes back to the queue) and pings the live screens | headed |
| QA-023 | fixed | End of day records which panels it closed (ids in its audit entry); Reopen brings those back as Available (interviewer still active) | headed |
| QA-024 | fixed | "Add a panel" is folded when the day already has panels (stays open while adding several) | e2e drive (two panels in a row) |
| QA-025 | fixed | Manual pick list: token · name · position | headed |
| QA-027 | fixed | The setup checklist names interview rounds with no required score; new tenants' first sample criterion is required | checklist |
| QA-029 | fixed | "Mark joined" only with an Accepted offer (server rule `canMarkJoined`); the confirmation names the planned joining date when the joined date is earlier and says it can't be undone | unit test, e2e phase3 |
| QA-030 | fixed | "Why did they decline?" lists only non-skill / neutral categories; "Good but high cost" needs asked > offered / budget when both are known | unit tests |
| QA-031 | fixed | Joining soon: "Offered 3.4 LPA" | headed |
| QA-034 | fixed | Bulk rows "Score 93 / 100"; "List built …" only once a list is built; the push name starts empty, with the suggested name one click away | e2e rediscovery (push named by HR) |
| QA-035 | fixed | Call-backs leave out people in the building today (visit in progress); after a withdrawal the profile says "Consent withdrawn …: no call-backs" (no stale "Call-back set.", no form); "Mark contacted" defaults to Call and a likely purpose | headed |
| QA-036, QA-038 | fixed in Group B | confirmations | — |
| QA-040 | fixed | A page the role can't use redirects with `?notAllowed=1` and the start page says "That page is not part of your role…" (never on the lobby TV) | e2e staff + qa-fixes |
| QA-041 | partly | Audit viewer: details as "key: value", records linked ("open") instead of raw UUIDs; CSV in IST with names (ids kept as the last column); two-factor switched on / off audited. **Left:** `settings.update` still lists changed keys without old → new values, and wrong two-factor codes are not audited (no user is known at that point; the plugin's own lockout counts them) | unit test, e2e phase3 audit CSV |
| QA-042 | fixed | The retention card says when the deletion job is off on this server (PURGE_JOB=off) and names who is due in the next 7 days (up to 20, linked) | headed |
| QA-043 (C7) | fixed | "Withdrawal of consent" request kind with "Withdraw consent now" (same action as on the profile, completes the request). Kinds shown with their labels (they were raw codes: the labels came from a client module the server page could not read). A joined employee's erasure request says so instead of asking for ERASE. The access ZIP has a plain-text summary.txt (IST dates, words) besides data.json | e2e phase3 (erasure, access), headed |
| QA-044 | fixed | Company → Token prefix explains that a new prefix applies from the next token and the day's numbering carries on | headed |
| QA-045 | fixed | Change-password has its own per-address limit (30 a minute; the plugin default was 3 per 10 s) | headed |
| QA-046 | fixed | Candidate export: reject reason, why not hired, average score (of 5), how they heard | unit test (columns) |
| QA-047 | fixed | Reports: "Reports cover up to 1 year", and when a longer range was asked "The start was moved to …"; the chart's end labels carry the year | headed |
| QA-048 | fixed (message) | After too many wrong codes the plugin refuses every code for that sign-in (`TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE`, read in its source) or locks two-factor for 15 minutes: the sign-in page now says so instead of "not right or already used" | code read; not re-run (it burns recovery codes) |
| QA-050 | fixed | Candidates page: the Setup and Server status cards fold to one line (status opens itself when something needs attention), filters beyond the search box sit under "More filters" (open when one is in use); from 1536 px the header and pages use more width and names truncate later | screenshots 1366 / 1920 |
| QA-052 | fixed | A locked account answers a wrong password exactly like any wrong password; only the right password learns about the lock (and the attempt is not counted again) | e2e security (wrong while locked → "Wrong email or password"; right → locked) |
| QA-053 | partly | `/api/health` no longer gives exact free bytes (0.1 GB only). **Left:** version and storage driver stay public because the install / update / restore scripts and the AWS checklist read them; a minimal public answer needs those scripts changed together | e2e security |
| QA-054 | fixed | A consent recorded later by HR shows "— (recorded by HR)" instead of a language nobody chose | headed |
| QA-028 | deferred | Drive board 1.7–1.85 s / Joining soon 1.6 s with 10,000 candidates. Needs a measured profiling session on a 10,000-candidate tenant before changing the board's queries (the board re-reads on every live ping, so a blind change risks the drive day). Next phase | — |
| QA-019 | deferred | Current employer, designation, alternate mobile, locality: new personal-data fields change what the privacy notice lists (legal review) and the intake, correction and export screens. Product decision first | — |

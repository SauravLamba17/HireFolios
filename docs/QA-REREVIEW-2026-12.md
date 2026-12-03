# QA re-review — December 2026

Independent re-check of the Phase 6 fixes (commits 9b97394, 69e1ad4, a139a13, 5b8f363, 134855b) against the 54 findings
of docs/QA-REVIEW-2026-12.md, plus a full simulated drive day, a 10,000-candidate measurement and an exploratory pass on
everything Phase 6 touched. Report only: no app code, migrations, tests or docs were changed.

| | |
|---|---|
| Date | 03 Dec 2026 |
| Build | production build (`.next-verify`, Next.js standalone) on http://127.0.0.1:3197, started with an absolute path; builds and test runs under `scripts/stall-guard.mjs` |
| Browser | real Chrome, headed (Playwright driver), fake webcams; desk widths 1366×768, 1920×1080, 1024×768 |
| Data | fresh demo tenant (`npm run demo:seed`, DEMO_ADMIN_PASSWORD only in the process env) re-seeded once for the drive day; throwaway tenants "RR 2FA Co" (two-factor) and "RR Perf Co" (10,000 candidates); all removed afterwards. The `simplen` tenant was not used by the re-review |
| Staff | 9 people created on the Staff page (3 HR desks, 4 interviewers, a manager, the lobby TV), each through the forced first password change |
| Screenshots | `qa/screenshots/rereview/` (gitignored) |

## 1. Verdict

**Ready for the Simplen HR demo: yes. Ready for a pilot: yes, with two conditions.**

Every Major fix holds, including the hard cases in the re-review brief (three desks saving the same new mobile at once, a
deliberate second visit, a no-show after Selected, three settings changed after publishing a notice). A full simulated
drive day with 42 walk-ins, 69 interviews, a server restart, offers and End of day / Reopen ended with the board, the day
Excel and Reports agreeing to the number. No regressions were found; axe finds no serious or critical problem.

Conditions for the pilot:
1. **QA-101 (Major)**: on the consent screen a candidate can still get to the HR screens by pressing F5 and accepting the
   browser's "Leave site?" prompt, or by opening a second tab. The fix closed every in-page route; these are browser-level.
   Run the intake PC's browser in kiosk / app mode, or add a hand-back lock after a reload, before candidates use it alone.
2. The new privacy-notice wording (QA-006) and every Hindi text (notice, token line) need legal and native-speaker review
   (already listed by Phase 6).

QA-048 (two-factor) is only partly fixed (QA-103), and the four other new findings are Minor.

## 2. The 54 original findings

Counts: **49 confirmed fixed**, **1 still failing** (QA-048, partly improved), **2 partly as claimed** (QA-041, QA-053),
**2 deferred as claimed** (QA-019, QA-028), **0 regressed**.

| ID | Sev. | Re-review status | Evidence (steps re-run; screenshot in qa/screenshots/rereview/) |
|---|---|---|---|
| QA-001 | Major | confirmed fixed | Same mobile + same position again → "Already registered today for this position: token D-013, by Priya Sharma (HR)…"; other position → D-015; with a reason → D-016 (reason stored) |
| QA-002 | Major | confirmed fixed | Three HR desks saved the same new mobile at the same moment, twice: one token each time (D-013, D-014), the other two desks "Already registered by <HR> at <time> (token …)"; database: one candidate, one visit, winner's name kept. QA-002-race-run1/2-desk2/3 |
| QA-003 | Major | confirmed fixed | D-013 passed HR screen + Ops round on real panels → Selected; D-016 (same day, same job) no-show → profile header and summary "Selected", offer box on D-013, list "Selected", Joining soon lists them. QA-003-profile-selected-kept |
| QA-004 | Minor | confirmed fixed | "Rahul    Kumar   Test" saved as "Rahul Kumar Test" (D-018, D-019) |
| QA-005 | Major | confirmed fixed (all in-page routes); see QA-101 | Twice at 1366: header clicks, Tab ×25 / Shift+Tab ×25 (focus never reaches the staff page), "/" + typing + ↓ + Enter, Esc, browser back, Alt+Left, right-click: still on the notice. F5 / second tab: QA-101. QA-005-consent-after-routes-run1/2 |
| QA-006 | Major | confirmed fixed (wording: legal + Hindi review) | EN + HI: no "office computer", "stored securely on systems…", CV files or photos, pool period, contact sentence, "The HR team of"; label "Version effective 03 Dec 2026" / "सूचना का संस्करण, लागू: 03 Dec 2026"; no internal id |
| QA-007 | Major | confirmed fixed | Published v2; changed photo / data retention, company name, then talent-pool months: consent EN + HI byte-identical each time, prompt shown, D-017 consent kept v2; publishing v3 / v4 showed the new figures (150 / 300 days, new name, 18 months / 18 महीने). QA-007-* |
| QA-008 | Minor | confirmed fixed | Contact missing → listed under Before publishing, Publish disabled; English-only edit saved and reloaded → "Only the English text was changed. Candidates reading हिन्दी still see the old wording." QA-008-one-language-warning |
| QA-009 | Minor | confirmed fixed | Header link and quick-look ask "Leave this candidate?"; Stay keeps; Restore after leaving and after a reload; a second tab has no offer (per tab by design). QA-009-after-discard |
| QA-010 | Minor | confirmed fixed | Typing the mobile while /intake was still loading kept all 10 digits, twice |
| QA-011 | Minor | confirmed fixed | "fake.pdf is not a real PDF file (its contents don't match its name)…" at once; a real PDF is listed, twice |
| QA-012 | Minor | confirmed fixed | DOB 2010 → "Under 18: this candidate can't be registered…", focus on Date of birth, twice |
| QA-013 | Minor | confirmed fixed | Empty Next: no browser bubbles, focus on the Position choice, twice |
| QA-014 | Suggestion | confirmed fixed | Save step shows date of birth, city, experience, CTC now / expected, notice period, night shift / voice. QA-014-save-step-run1/2 |
| QA-015 | Suggestion | confirmed fixed (Hindi line: native review) | Hindi line, "Print token slip", "Keep 1 more minute" (30 → 90 s). The paper slip itself was not printed. QA-015-token-run1/2 |
| QA-016 | Minor | confirmed fixed | Cooldown banner for Knowledge (D-035) and Communication (D-028) rejections; none for Cost, Notice, Shift, Seat filled (D-015, D-016, D-020, D-030). QA-016-noncost-no-cooldown |
| QA-017 | Suggestion | confirmed fixed | Returning candidate's source pre-filled ("Walk-in (saw the board / heard nearby)") |
| QA-018 | Minor | confirmed fixed | Position radios: one Tab stop; arrows move and select, twice |
| QA-019 | Suggestion | deferred (as claimed) | No employer / designation / alternate mobile / locality fields at intake |
| QA-020 | Minor | confirmed fixed | Drive day: board = day Excel = Reports (42 walk-ins, 20 selected, buckets add up to 42); see section 6 |
| QA-021 | Minor | confirmed fixed | Server stopped 20 s during the drive day: TV "Reconnecting…", board / interviewer "Reconnecting… the server is not answering", no browser error page, back by themselves; TV "Now calling" cleared after the last interview and after End of day. QA-021-*-dayrun |
| QA-022 | Minor | confirmed fixed | Deactivating Vikram Rao ("Deactivate Vikram Rao?") closed Room D on the board; reactivated after |
| QA-023 | Minor | confirmed fixed | End of day → 0 panels; Reopen → 4 panels back (twice) |
| QA-024 | Suggestion | confirmed fixed | After a reload with panels: "Add a panel" folded, "Waiting" heading at y=630 of 768. QA-024-board-1366-panels |
| QA-025 | Cosmetic | confirmed fixed | Pick list "D-013 · Race Person 1A · AR Caller (demo)" |
| QA-026 | Minor | confirmed fixed | "Choose Pass, Hold or Reject." clears once the form changes; interviewer cost box "Cost details (optional)"; "D-044: Rejected — saved. The panel is free." QA-026-interviewer-cost-box |
| QA-027 | Suggestion | confirmed fixed | Setup checklist flags "Interview rounds with no required score: HR screen, Ops round" (the demo seed makes its own rounds, so the new-tenant seed change was not exercised) |
| QA-028 | Minor | deferred (as claimed) | Measured, section 5: drive board now 0.26–0.30 s (was 1.7–1.85 s); Joining soon 0.9–1.9 s (QA-104) |
| QA-029 | Minor | confirmed fixed | Offered (pending): no Mark joined; accepted with joining 17 Dec → Mark joined on 03 Dec → "The planned joining date is 17 Dec 2026; this says 03 Dec 2026 … This can't be undone." QA-029-join-early-warning |
| QA-030 | Minor | confirmed fixed | Decline reasons: no skill categories; asked 3.3 vs offered 3.4 LPA → only "Near-miss" suggested, no "Good but high cost". QA-030-declined-profile |
| QA-031 | Cosmetic | confirmed fixed | Joining soon: "Offered 3.2 LPA · joining 17 Dec 2026" |
| QA-032 | Minor | confirmed fixed | Manager: Reports "Why we didn't hire" 9 links, Cost → 4 candidates; why=cost & score ≥ 3.5 → 3; Suggestions 7 cards, nobody twice. QA-032-suggestions-one-card |
| QA-033 | Minor | confirmed fixed | All six weights 0 → "At least one ranking weight must be above 0…", weights kept |
| QA-034 | Cosmetic | confirmed fixed | "Score 93 / 100"; "List built" only after building; push name empty with the suggested name one click away |
| QA-035 | Minor | confirmed fixed | After a withdrawal "Consent withdrawn on 03 Dec 2026: no call-backs." (no form); Mark contacted How = Call; Sample candidate 17 walked in (D-043) → gone from Call-backs. QA-035-callbacks-in-building |
| QA-036 | Minor | confirmed fixed | "Mark Do not contact?" → Cancel → not set |
| QA-037 | Minor | confirmed fixed | Tabs Company › Jobs… › Lists › Privacy notice › Rediscovery › Security; "Confirmed 20 items as they are."; "Save all changes (2)" → "Saved 2 changes."; checklist "Setup: 3 of 7 done" |
| QA-038 | Minor | confirmed fixed | "Make Sana Khan Manager?" → Cancel → role unchanged |
| QA-039 | Major | confirmed fixed | 15 fields corrected through the form; under-18, bad mobile and another person's mobile refused; audit + request log name fields only. QA-039-after-full-correction |
| QA-040 | Minor | confirmed fixed | HR /dashboard/settings → /intake?notAllowed=1 + notice; interviewer and manager likewise; TV → /tv, no notice; Dismiss works by keyboard |
| QA-041 | Minor | partly (as claimed) | Details in words, 29 "open" links, CSV "When (IST),Action,By,…"; two-factor set-up audited (user.two_factor_start / _on). Still: settings changes list keys only; wrong two-factor codes not audited |
| QA-042 | Minor | confirmed fixed | "The job is turned off on this server (PURGE_JOB=off): nothing is deleted automatically." (nobody was due, so the names list was not shown) |
| QA-043 | Minor | confirmed fixed | "Withdrawal of consent" kind → "Withdraw consent now" → Completed; kinds shown with labels; joined person's erasure: no Erase button, "joined as an employee…"; access ZIP has summary.txt (IST, words). QA-043-privacy-requests |
| QA-044 | Suggestion | confirmed fixed | Company: "A new prefix is used from the next token; the day's numbering carries on…" |
| QA-045 | Minor | confirmed fixed | 9 forced password changes from one PC in 15 s, twice: none limited |
| QA-046 | Suggestion | confirmed fixed | Candidate export ends with Reject reason, Why not hired, Average score (of 5), How they heard |
| QA-047 | Minor | confirmed fixed | From 01 Dec 2024 → "Reports cover up to 1 year. The start was moved to 03 Dec 2025…" |
| QA-048 | Minor | still failing (partly improved): QA-103 | Real codes: the 6th wrong code says "Too many wrong codes for this sign-in. Start again…", and the lockout says "locked for 15 minutes"; but on the same screen a valid unused recovery code is still refused "not right or was already used" (twice). Section 4 |
| QA-049 | Minor | confirmed fixed | axe: 0 serious / critical on 22 pages |
| QA-050 | Minor | confirmed fixed | Admin candidate list: first row at y=689 of 768 (1366 and 1024); at 1920 company and user names not truncated. QA-050-candidates-admin-* |
| QA-051 | Minor | confirmed fixed | axe: no label-content-name-mismatch |
| QA-052 | Minor | confirmed fixed | Twice: 5 wrong → 6th wrong while locked "Wrong email or password."; right password → "This account is locked for 15 more minutes…". QA-052-run2-right-password-locked |
| QA-053 | Suggestion | partly (as claimed) | /api/health: freeGB only (no exact bytes); version and storage driver still public |
| QA-054 | Cosmetic | confirmed fixed | Consent recorded later by phone: language "— (recorded by HR)" |

## 3. New findings

Each reproduced twice; IDs continue from the review.

| ID | Severity | Screen | Finding |
|---|---|---|---|
| QA-101 | Major | Intake → Consent | F5 + "Leave" on the browser's prompt (or a second tab, or the address bar after Tab leaves the page) takes the candidate out of the consent screen to the HR intake page with the full staff header and quick-look ("Sample" → 8 other candidates) and the restore prompt with their name and mobile |
| QA-102 | Minor | Drive board | "Interviews finished" counts offer and joined updates (73 shown for 69 interviews; one more offer save → 74); the same count feeds the average interview time used for wait estimates |
| QA-103 | Minor | Sign in (two-factor) | After "Too many wrong codes for this sign-in" the code form stays; the next code, even a valid unused recovery code, is refused "not right or was already used" |
| QA-104 | Minor | Joining soon | Lists every visit ever marked Selected, with no time window or paging: 2,495 rows, 3.7 MB, p95 up to 1.9 s at 10,000 candidates |
| QA-105 | Minor | Settings → Privacy notice | Two admin windows: B loads the draft, A saves an edit, B presses Publish → B's stale copy is saved and published, A's saved edit is lost without a warning |

**QA-101 (Major).** Steps (HR desk, 1366): New candidate → details → "The candidate can see the screen" → press F5 → browser
"Leave site?" → Leave. Expected: the page reopens on a hand-back screen (or stays candidate-only). Actual: /intake with the
staff header; "/" + "Sample" lists 8 other candidates; the restore prompt shows the candidate's name and mobile. Reproduced 2/2
(QA-005-after-F5-accepted, QA-101-after-F5-accepted-run2). Same class: Ctrl+T / middle-click opens a signed-in HR tab (20
candidates listed); Tab past the last control moves focus to the browser's address bar. Root-cause hint: a page cannot block
reload or a new tab, and the consent state is not kept across a reload. Fix: remember "candidate screen active" in
sessionStorage and show a hand-back lock (HR confirms) after a reload of /intake; run the intake PC's browser in kiosk / app
mode (no address bar, F5 or tabs).

**QA-102 (Minor).** Steps: run a day with interviews and record offers. Expected: "Interviews finished" = interviews.
Actual: 73 for 69 interviews / 69 scorecards; saving one more offer → 74 (2/2; DAY-board-end-of-day,
QA-102-finished-counts-offer-save). Root cause: recordOffer / markJoined write queue_events "completed"; boardState's timing
query counts every "completed" after a "called" (src/lib/drive.ts). Fix: give offer / joined their own event, or count only
"completed" events that have an interviewer.

**QA-103 (Minor).** Steps (throwaway tenant, real codes): sign in → 6 wrong authenticator codes → "Too many wrong codes for
this sign-in. Start again…" → on the same screen enter a valid unused recovery code. Expected: "start again" (or back to the
password step). Actual: "That recovery code is not right or was already used." Starting again with the password, the same
code signs in (2/2; QA-048-valid-recovery-refused-run2). Root-cause hint: the plugin ends the challenge on
TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE, the next verify fails with a different error that login-form.tsx maps to "not right".
Fix: on that error, return to the password step.

**QA-104 (Minor).** Steps: 10,000-candidate tenant → Joining soon. Expected: upcoming joiners, quickly. Actual: 2,495 rows,
3,677 KB, p50 ~0.93 s, p95 1.0–1.9 s (2/2 runs). Root cause: dashboard/joining/page.tsx selects outcome = 'selected' with no
time window. Fix: window (e.g. selected in the last 90 days or joining date ahead) and paging. (The seed has more stale
Selected visits than a real office would, but nothing ever removes them from this page.)

**QA-105 (Minor).** Steps: admin window A and B on Settings → Privacy notice; A starts a draft and saves; B loads; A edits a
paragraph and saves; B presses Publish. Expected: B is told the draft changed, or the saved draft is published. Actual: B's
copy is published; A's edit is not in the published version (2/2, checked in privacy_notices.texts; QA-105-*). Root cause:
api/settings/notice "publish" saves the request's draft before publishing, with no version check.

## 4. QA-048 with real codes (throwaway tenant "RR 2FA Co")

Two-factor was turned on for a test user with a real authenticator code computed from the set-up key; 10 recovery codes
were kept in memory only (nothing printed or saved).

| Step | Message | Result |
|---|---|---|
| Recovery code #1 | signed in → /intake | ✓ |
| Recovery code #1 again | "That recovery code is not right or was already used." | ✓ |
| Wrong authenticator codes 1–5 | "That code is not right. Use the current 6-digit code…" | ✓ |
| 6th wrong code | "Too many wrong codes for this sign-in. Start again: sign in with your password, then enter a code." | ✓ new message |
| Next code on the same screen | wrong: "That code is not right…"; valid unused recovery code: "…not right or was already used." | ✗ QA-103 (2/2) |
| Same recovery code after starting again with the password | signed in | proves it was valid |
| Wrong codes across sign-ins until the plugin lockout | "Too many wrong codes: two-factor sign-in is locked for 15 minutes. Wait, or ask your admin to reset your two-factor." | ✓ |
| Valid authenticator code while locked | same locked message | ✓ |
| Audit | user.two_factor_start, user.two_factor_on | ✓ |

The per-person limits (10 code checks a minute) also showed "Too many attempts. Wait a minute and try again." when my runs
went faster than a person would.

## 5. Performance (QA-028, measurement only)

Throwaway tenant "RR Perf Co": 10,000 candidates, 15,000 visits over two years (40 waiting today), 13,715 scorecards,
talent-pool consents and tags. Signed-in HR, HTTP time for the whole page / API answer, 2 warm-ups then 20 runs (export 10),
run twice. Milliseconds.

| Screen | Run 1 p50 / p95 | Run 2 p50 / p95 | Size |
|---|---|---|---|
| Candidate search (name) | 199 / 309 | 250 / 309 | 88 KB |
| Candidate list, no filter | 978 / 1,002 | 939 / 989 | 88 KB |
| Quick-look (API) | 137 / 150 | 117 / 132 | 3 KB |
| Profile (2 visits) | 83 / 92 | 39 / 49 | 87 KB |
| Drive board (40 waiting) | 301 / 316 | 255 / 285 | 98 KB |
| Drive board, browser load event | 520 / 579 | 568 / 678 | — |
| Joining soon | 947 / 1,872 | 918 / 1,006 | 3,677 KB |
| Pool | 341 / 380 | 334 / 369 | 205 KB |
| Bulk ranking | 529 / 557 | 536 / 560 | 440 KB |
| Reports (1 year) | 86 / 93 | 83 / 100 | 209 KB |
| Excel export (all 10,000) | 2,539 / 4,253 | 2,570 / 3,160 | 869 KB |

Slowest query (EXPLAIN ANALYZE, candidate list without filters, same SQL as searchCandidates): **357–393 ms** over 3 runs.
The plan is a WindowAgg over all 10,000 candidates: the per-candidate lateral lookups (the primary visit with its sort, the
latest consent, the photo, the average score) run for every candidate because count(*) over () and ORDER BY la.token_date need
them before LIMIT 25. Joining soon's SQL takes 27 ms; its time goes into rendering 2,495 rows with risk hints (QA-104).
QA-028's drive board is now well under 1 s; Joining soon and the unfiltered list are around 1 s. The tenant was deleted.

## 6. Drive-day simulation (fresh demo tenant)

Fresh demo tenant (12 sample walk-ins) plus 30 walk-ins registered by 3 HR desks in parallel (17 s, 30 distinct tokens
D-013…D-042, interleaved between desks). Panels: Room A Anjali, Room B Rohit (HR screen), Room C Sana, Room D Vikram (Ops
round); lobby TV open at 1920. 3 no-shows and 1 walk-away from the waiting list; 69 interview decisions with rejects in every
category (communication, typing, knowledge, cost, notice, shift, no-show, seat filled, other) and 3 holds. The server was
stopped for 20 s at 13:16 mid-day (TV and board kept their screens with "Reconnecting…", then came back by themselves).
Offers: D-018 offered (pending), D-017 declined (cost), D-013 accepted and marked joined before the planned date. End of
day → TV "Interviews have finished for today." → Reopen (4 panels back) → End of day again.

| | Board summary | Day Excel | Reports (that day) |
|---|---|---|---|
| Walk-ins | 42 | 42 (42 rows) | 42 |
| Selected (passed every round) | 20 | 20 | 20 (48%) |
| Selected, offer pending | 18 | 18 | — |
| Joined | 1 | 1 | 1 |
| Offer declined | 1 | 1 | — |
| Rejected | 15 | 15 | 15 |
| On hold | 3 | 3 | — |
| No-show | 3 | 3 | 3 |
| Walked away | 1 | 1 | — |
| Still waiting or in a room | 0 | 0 | — |

The buckets add up to 42 in both the board and the Excel. The one number that does not match reality is the board's
"Interviews finished" (73 for 69 interviews, QA-102). Two later checks added D-043 and D-044 to the day.
Screenshots: DAY-board-mid-day, DAY-tv-mid-day, DAY-board-end-of-day, DAY-reports-today.

## 7. Accessibility and screen sizes

| | Review (02 Dec) | After Phase 6 | Re-review (03 Dec) |
|---|---|---|---|
| axe WCAG 2.1 AA, serious + critical | contrast (status chip, "No photo", intake steps, board links) on 4 screens; account-menu name on every page | 0 on 22 pages | **0 on 22 pages × 6 roles** |
| Consent screen (EN / HI) | — | — | 0 violations of any impact; Hindi blocks carry lang="hi" |

Screens at 1366×768, 1920×1080 and 1024×768: 12 changed screens × 3 widths, no horizontal overflow
(`rr-*-1366/1920/1024.png`). Admin candidate list: first row at y=689 of 768 at 1366 and 1024.

## 8. Test commands (before cleanup)

| Command | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean |
| `npx vitest run` | 246 passed (19 files) |
| `npm run smoke` (3197) | 168 / 168 |
| Playwright, `PW_CHANNEL=chrome`, full suite | 60 passed, 3 skipped (need E2E_LAN_URL / a Caddy run / a two-factor-required server) |
| `npm run dev:check` | 24 pages, no build errors |
| `npm run db:check` | PostgreSQL 16, 10 migrations, pg_trgm |

All ran under `scripts/stall-guard.mjs`; no stall. Note: the existing e2e specs (intake, staff, header) use the dev
database's seeded `simplen` tenant and remove their rows afterwards; `simplen` was back to 0 candidates after the run.
Tooling note: the stall guard watches output, so it is right for builds and test runs but would stop a quiet long-running
server after 10 minutes; servers were started directly with an absolute path.

## 9. Needs a person

- Legal review of the notice text (QA-006) and a native-speaker check of every Hindi text (notice, token line).
- A real USB webcam on the intake PC: the re-review used fake webcams and photo uploads.
- A decision on QA-101's mitigation (kiosk / app mode for the intake PC browser is a setting, not code).
- Product decisions for QA-019 (extra intake fields) and QA-028 / QA-104 (Joining soon window).

## 10. Cleanup

- Demo tenant removed (`npm run demo:clear`, rows and files); throwaway tenants "RR 2FA Co" and "RR Perf Co" (10,000
  candidates) removed; 4 empty upload folders left by today's test tenants removed (0 files in them).
- Tenants left: `simplen` only, with **0 candidates** (untouched by the re-review; the e2e suite adds and removes its own rows).
- Test server (3197) and the headed Chrome driver stopped; the permanent dev PostgreSQL service is still running.
- The scratch file with the generated test passwords is deleted; no password, TOTP secret or recovery code was printed,
  saved elsewhere or shown in a screenshot.

## 11. Fix log — Phase 6.1 (2026-12-03)

Fixes for QA-101 to QA-105, and every e2e / smoke / dev-check run moved out of the `simplen` tenant. Re-tested with the
re-reviewer's steps in a headed Chrome on a fresh production build, twice each. Screenshots in the gitignored
`qa/screenshots/fixes-6-1/`: `before-*` are the re-review's own screenshots of the old build (none existed for QA-104: its
"before" is the measurement in section 5), `after-*` the new runs, `sizes-*` the changed screens at 1366, 1920 and 1024.

| ID | Status | What changed | Re-tested (twice, headed Chrome) |
|---|---|---|---|
| QA-101 | fixed | Opening the consent screen locks this sign-in on the server (`sessions.candidate_screen_at`, migration 0010, add-only) and then sets a flag every tab of the browser sees (`localStorage`). Until consent is done ("HR: continue to CV"), the candidate is cancelled, or HR types their own password, every staff page of that browser shows only the candidate-safe `/hand-back` screen (English + Hindi; no header, quick-look, names or restore prompt), and every API answers 423, including the session details. "Back to HR" on the notice also needs HR's password. Wrong passwords count towards the normal account lock (at the limit that browser is signed out); "Not you? Sign out" lets another staff member take over the PC. Lock, release, unlock, wrong password and sign-out are audited with ids only. Docs: INSTALL.md 9.1 and DEPLOY-AWS.md section 11 (Chrome / Edge app or kiosk mode, no saved passwords on the intake PC) | Each run: a staff tab already open, F5 + "Leave", a second tab with typed addresses (`/dashboard`, a search for the candidate's name, `/intake`, `/dashboard/settings`, `/`) and the back button: 8 of 8 show only the hand-back screen; lookup, quick-look and session APIs 423; a wrong password refused; HR's password unlocks to `/intake`, where the reloaded tab offers the typed details back. after-QA-101-*-run1/2 |
| QA-102 | fixed | "Interviews finished" and the average interview time on the drive board (and the wait estimates built on them) count only "completed" events written by an interviewer's decision (`interviewer_id` set), as Reports already did. Offers, joining and manager overrides also write "completed", without an interviewer, so they no longer count. Fixed in the query (`src/lib/drive.ts`), no subtraction | A drive day with 5 interviews: saving an offer (run 1 "offered", run 2 "accepted") left "Average interview today: 18 min over 5 finished." unchanged. after-QA-102-*-run1/2 |
| QA-103 | fixed | When the two-factor plugin ends the sign-in (too many wrong codes, or an expired sign-in) the form goes back to the email / password step with the reason and the cursor in the email box, so no code box is left that would refuse a valid recovery code as "not right or already used" | Real codes, two HR users with two-factor: wrong recovery codes 1–5 refused, the 6th ends the sign-in → email / password step with "Too many wrong codes for this sign-in. Sign in with your password again, then enter a code."; password again → an unused recovery code signs in. after-QA-103-*-run1/2 |
| QA-104 | fixed | Joining soon lists only who is due: planned joining date within the next N days or already past (default 30), or Selected in the last M days with no date (default 60); both in Settings → Rediscovery → "Joining soon list". 50 per page with Previous / Next. The page counts the selected visits outside the window (linked to the candidate list, status Selected) and says Reports count everyone selected in their date range, including joined and declined | 10,000 candidates (the re-review's data): 214 due + 2,281 outside the window = the 2,495 selected the re-review listed; 94 KB per page (was 3.7 MB), p50 31–33 ms, p95 37–41 ms over 20 loads (was up to 1.9 s); 50 per page, `?page=999` shows the last page. after-QA-104-*-run1/2 |
| QA-105 | fixed | The notice editor sends the draft's stamp (id + last save; new columns `updated_at`, `updated_by`, migration 0011, add-only). Save, publish and discard from a window that loaded an older draft are refused with 409 "This draft was changed by <name> at <time> — reload the page to see it" (or "published by" / "discarded by"); what that window typed stays on screen | Window B's publish and save refused naming Asha and the time; the draft kept A's edit, not B's; after a reload B saw A's text and published; A's old window was then refused "published by Bala". after-QA-105-*-run1/2 |
| Test isolation | done | No e2e spec, smoke run or dev check signs in to, changes or deletes a non-test tenant. The five specs that used the `simplen` seed admin (browsers, intake, manual-intake, settings-data, staff) and `npm run dev:check` make their own throwaway tenant (`e2e/tenant.ts`, removed afterwards with every row and file). Guard: `signIn` / `submitSignIn` refuse an account whose tenant slug does not start with `e2e-`, `smoke-` or `demo-`, and so do the smoke test's sign-in, tenant creation and clean-up (they throw) | `simplen` before / after the final full test run: see below |

Automated tests: e2e `fixes-6-1.spec.ts` (QA-101 with an open tab, reload + Leave, a second tab, typed addresses, back,
wrong / right password, continue / cancel release, sign-out; QA-104 window, setting and pages; QA-105 save / publish /
discard from a stale window), `drive.spec.ts` (QA-102: an offer after the end of day leaves "Interviews finished" at 3),
`security.spec.ts` (QA-103 with real codes), `session.test.ts` (pages redirect, APIs 423, only the unlock API allowed).

New issues found while fixing (written down before fixing):

| # | What | Where | Steps | Severity | Status |
|---|---|---|---|---|---|
| N1 | Lock race: a staff tab that was already open reached `/hand-back` before the server had saved the lock, found "not locked", cleared the browser flag, and that sent the consent tab back to the HR screen with the lock off | intake consent + another open tab | HR has `/dashboard` open in tab 1 and opens the consent screen in tab 2 | Major (defeated the lock) | fixed: the browser flag is set only after the server confirms the lock, and only if the screen still faces the candidate (found by the new e2e test) |
| N2 | The hand-back screen had no way out but HR's password: another staff member taking over the intake PC, or HR who forgot the password, was stuck until the 12-hour session ended | `/hand-back` | HR A turns the screen; staff member B needs that PC | Minor | fixed: "Not you? Sign out" ends that sign-in (audited) and opens the sign-in page; nothing is shown |
| N3 | After the two-factor sign-in ended, the form showed email and password again but the keyboard focus was left on the page | `/login`, code step | password, then 6 wrong codes (or let the sign-in expire), Enter | Minor (accessibility) | fixed: the email box takes the focus (e2e + headed re-test) |
| N4 | `npm run dev:check` ran the app's deletion job (15 s after its `next dev` starts) over every tenant, so each check added a "retention.purge" audit row (0 deleted) to `simplen`: the first final run showed audit_log 749 → 751 | `scripts/dev-check.mjs` | run `npm run dev:check`, count simplen's audit rows | Minor (test isolation) | fixed: dev:check gives its `next dev` an all-day OFFICE_HOURS, so the job is scheduled (still checked) but never runs; the final run was repeated from a new snapshot |
| N5 | A company with no office location gets an error page (500 "No location is set up") on Drive, Interview and the lobby TV instead of a message | `/dashboard/drive`, `/interview`, `/tv` | a tenant without a `locations` row (found when dev:check first ran in its new tenant) | Minor | deferred: present before Phase 6.1 and outside its five items; every company made by the seed, the demo and the test helpers has a location |

Tester pass on the changed screens (HR, admin, manager, interviewer; keyboard only; reload / back; two tabs; two
windows): "Back to HR" is 4 Tabs away and opens with the cursor in the password box; the hand-back screen starts in the
password box (Tab: Unlock, Not you? Sign out); a tab still showing the consent screen goes back to HR's screen when HR
unlocks in another tab; jumping back in the browser history from the consent screen to a candidate list opened earlier
in that tab lands on the hand-back screen without showing the list; admin intake gets the same lock; manager and
interviewer opening `/hand-back` go to their start page and get 403 from the lock API; a second sign-in in another
browser window is not locked (the lock belongs to the browser where the screen was turned). Joining soon pages by
keyboard, `?page=abc` / `-3` / `999` handled, reload and back keep the page; a notice draft discarded in another window
is reported as "discarded by <name> at <time>". Observation, not a code issue: in the first full Playwright run one
worker process crashed once (Windows 0xC0000409) in `drive.spec.ts`; the spec passed in every run after.

Checks (final, on the last build): `npx tsc --noEmit` and `npm run lint` clean; vitest 251 passed (19 files); `npm run smoke` 168/168; Playwright (real Chrome, production build on 3197) 63 passed, 3 skipped (need `E2E_LAN_URL`, a Caddy run and a two-factor-required server, as before); `npm run dev:check` 24 pages; `npm run db:check` 12 migrations, pg_trgm; axe-core WCAG 2.1 AA on 9 changed screen states (notice with the "Back to HR" password, hand-back, hand-back after a wrong password, Joining soon pages 1 and 2 at 10,000 candidates, drive board, Settings → Rediscovery, privacy notice, login): 0 serious / critical; changed screens at 1366×768, 1920×1080 and 1024×768: 24 screenshots, no sideways overflow; `npm run package`: `release/hirefolios-0.1.0` (2,447 files, no source, env files or secrets; 70 MB zip). Builds, test runs and the package ran under `scripts/stall-guard.mjs`: no stall.

`simplen` rows (count and an md5 of every row, per table, before and after the final full test run — tsc, lint, vitest,
smoke, full Playwright, dev:check, db:check): **identical** in all 33 tables (count and checksum): 0 candidates; tenants 1, users 1, sessions 182, accounts 1, audit_log 751, drives 5, daily_counters 5, exports 32, option_items 98, tenant_settings 28, jobs 11, stages 7, reject_reasons 10, privacy_notices 1, locations 1, every other table 0. The first final run found audit_log 749 → 751 (N4: two "retention.purge" rows from dev:check's deletion job, nothing deleted); after the fix the whole run was repeated from a new snapshot with no change. Rows left in `simplen` by test runs from before Phase 6.1 (182 sessions, audit rows, 5 drive days, 32 export records) were not touched.

Not changed, as asked: QA-019, QA-028 (other than Joining soon), QA-041, QA-053.

# Progress

Phase 5 is complete (2026-11-14): AWS-ready (S3 or local file storage, managed PostgreSQL over TLS, container + compose,
two-factor sign-in, lockout, limits, IP allow-list, security headers, encrypted S3 backups, docs/DEPLOY-AWS.md); not deployed.
Phase 3.6 (2026-11-13): candidate 360 + rediscovery (hiring summary, quick-look, tags and suggestions, contact
etiquette, call-backs, consent after the visit, pool, bulk hiring lists, pushes, joining-risk hints, reports).
Phase 3.5 (2026-11-12): lists, privacy notice and company profile in the database with Settings screens,
configuration checked at start-up, a permanent dev PostgreSQL 16, pinned versions and an office machine check.
Phase 3 (2026-11-11): native Windows install, no Docker for Simplen. Phase 4 is listed at the end.

## Phase 0 — Setup + login ✅ (2026-11-10)

- [x] Next.js 15 App Router + TypeScript + Tailwind v4 + ESLint, `src/`, `output: "standalone"`, system fonts only
- [x] `docker-compose.dev.yml` with Postgres 16
- [x] Drizzle ORM, migrations in `/drizzle`, `db:generate` / `db:migrate` / `db:seed`
- [x] Migration `0000_enable_pg_trgm`, then `0001_init_schema` (21 tables, `tenant_id` on every business table)
- [x] Better Auth self-hosted: email + password, public sign-up off, 12-hour sessions, deactivated users blocked
- [x] Roles admin / hr / interviewer / manager; one `ROLES` map; `getStaff`, `requireStaff`, `requireStaffApi`
- [x] Idempotent seed: Simplen tenant, 7 stages, 4 jobs, 1 sample location, first admin from env
- [x] Screens: `/login`, sign out, `/` role redirect, `/dashboard`, `/dashboard/users` (admin), `/intake` placeholder, `/account/password`
- [x] Staff management: add with temporary password, change role, deactivate / reactivate; every change audited (ids only)
- [x] Product name only in `src/lib/brand.ts`
- [x] `CLAUDE.md`, `PROGRESS.md`, `.env.example`, `.gitignore`
- [x] Verified: tsc, lint, build, vitest (16), Playwright (3), API/page QA (81 checks), browser QA (19 checks)

### Known issues / left open from Phase 0

- Docker is not installed on the dev PC used for Phase 0; verification ran on an embedded Postgres 16.x. Run `npm run db:up` once Docker Desktop is installed.
- `npm audit`: 1 high (PostCSS bundled inside Next 15, build-time only, processes our own CSS) and 5 moderate (esbuild-kit under drizzle-kit, dev only). The offered fix is Next 16; revisit when moving off Next 15.
- ~~No forced password change on first sign-in and no admin "reset password" yet.~~ Done in Phase 1.
- Staff emails are unique across all tenants (Better Auth requirement). Matters only for SaaS.
- Sign-in rate limit (3 tries / 10 s per IP) is in memory; it resets when the server restarts.
- Staff can rename themselves through Better Auth's `update-user` endpoint (role, tenant and active status are protected); not audited.

## Phase 1 — Intake + search (Simplen) ✅ (2026-11-10)

- [x] RCM fields (migration `0002_rcm_fields_settings_intake`, nothing dropped): certifications, coding specialties,
      EHR/PM software, night/US shift, voice process, typing WPM, languages, skills; jobs get required certifications,
      openings, min/max experience, open/paused/closed status
- [x] All pick-lists in `src/lib/options.ts` (sample lists for Simplen HR to confirm)
- [x] Seed adds the 11 Simplen positions (flagged `sample` until an admin saves them in Settings)
- [x] `/dashboard/settings` (admin): rename location; add / edit jobs; every change audited
- [x] Temporary passwords: forced change on first sign-in; admin "Reset password" (forces a change again, signs the user out); both audited
- [x] `/intake` tablet wizard: Mobile → Details → Consent (English/Hindi, candidate-facing full screen) → CV pages / upload → Photo → Save → Token
- [x] `GET /api/candidates/lookup`: prefill, last 10 visits, today's token, cooldown (HR only)
- [x] `POST /api/intake`: one transaction, daily IST token A-001…, consent row before file rows, idempotent on `client_request_id`,
      files removed if the save fails, possible duplicates (same email; similar name + same DOB)
- [x] `GET /api/files/[id]`: same-tenant staff only, nosniff, private cache, 404 for other tenants
- [x] `/dashboard` candidate list: fuzzy name, full text, email, partial mobile; 8 filters in the URL; 25 per page
- [x] `/dashboard/candidates/[id]` profile: details, RCM, visits, CV gallery / uploaded CV, consent record; views audited
- [x] Header: Candidates, + New candidate, Settings, Staff, name · role · Change password, sign out
- [x] Verified: tsc, lint, build, vitest (78), Playwright (10, fake camera, incl. LAN fallback), `npm run smoke` (52, localhost + LAN + fresh DB), QA script (46)

### Known issues / left open after Phase 1

- **Camera needs HTTPS.** Over plain `http://<LAN IP>` browsers block the live camera, so the tablet uses the camera-app
  fallback (works, tested). For the live camera with the oval guide, serve the app over HTTPS on the LAN (Phase 6, or sooner).
- **To confirm with Simplen HR / legal:** the 11 positions (Settings shows "Sample — check and save"), all option lists in
  `src/lib/options.ts`, and the privacy notice in `src/lib/notice.ts` (`NOTICE_VERSION = draft-2026-11-10`; English and
  Hindi; Hindi needs a native-speaker check). Changing the notice text means bumping `NOTICE_VERSION`.
- Databases seeded in Phase 0 also have the old sample jobs "AR Caller", "Medical Biller" and "Other" (the seed never
  deletes). Close them in Settings if not wanted. A fresh database only has the 11 new ones.
- `jobs.active` is kept only for compatibility and mirrors `status = 'open'`; drop it later (ask first).
- `tenants.token_prefix` is not used yet: tokens are `A-001`, `A-002`… per tenant per IST day.
- Typing speed is typed in by HR; no typing test yet.
- No tablet/device registration yet (`devices` table unused); `consents.device_id` stays empty.
- Interviewers have no candidate list yet (Phase 2). Any signed-in staff member of the tenant can open a file by id.
- Fuzzy name search does not use the trigram index (fine for tens of thousands of candidates; see `candidate-search.ts`).
- `npm run build` and `next dev` both write to `.next`; to build while dev is running use `NEXT_DIST_DIR=.next-verify`.
- E2E: headless Chrome's fake camera sometimes refuses to open (about 1 run in 10 on the dev PC, also without any app
  code); the test then uses the app's camera-app fallback and says so in the output.
- Still open from Phase 0: Docker not installed on the dev PC, `npm audit` findings in build tools (fix needs Next 16),
  staff emails unique across tenants, in-memory sign-in rate limit, staff can rename themselves via `update-user`.

## Phase 2 — Drive day + interviews ✅ (2026-11-10)

- [x] Migration `0003_drive_day_interviews` (adds only): stage interview flag + scorecard criteria + sample flag,
      `reject_reasons` table, tenant average interview minutes, drive close, panel drive/interviewer/status,
      application panel/decided/purge dates, queue event interviewer + note (+ `returned` event), scorecard decision,
      `display` role, one-candidate-per-panel unique index, one drive per location per day
- [x] Settings (admin): stages (rename, reorder, activate, interview round, criteria with "required"), reject reasons,
      average interview minutes; sample defaults flagged until saved; all audited
- [x] Drives auto-created per IST day and location; panels (room, interviewer, round, available / busy / away / closed)
- [x] `/dashboard/drive`: waiting by round (photo, token, minutes waiting, wait estimate or "—", cooldown/duplicate
      for HR), in interview by panel with timer, done today; Assign next, manual pick, back to waiting, no-show,
      walked away, end of day summary / reopen. Managers watch read-only
- [x] Live updates: SSE (tenant-scoped pings), 5 s polling while disconnected, automatic reconnect
- [x] `/tv` lobby screen (display role): now calling + 4 previous calls + waiting count, tokens and rooms only, chime toggle
- [x] `/interview`: panel status, candidate + RCM + CV side by side, earlier rounds, 1–5 scorecard, Pass / Hold / Reject (listed reason)
- [x] Stage/outcome rules in `src/lib/flow.ts` (unit-tested); purge dates on reject / no-show / walked away unless talent pool
- [x] Manager/admin override on the profile (reason required, audited); HR resumes on-hold candidates
- [x] Profile: per-visit rounds (interviewer, scores, decision, reason, time) and timeline
- [x] Interviewers only see candidates assigned to them (profile + files, enforced on the server)
- [x] Verified: tsc, lint, build, vitest (96), Playwright (14 incl. drive day in 5 browser contexts), smoke (75, localhost + LAN + fresh DB), QA (43 + 4 reconnect)

### Known issues / left open after Phase 2

- **To confirm with Simplen HR:** the stages and which are interview rounds, the scorecard criteria per round
  (sample: Communication, Process knowledge, Typing / voice, Attitude & stability), required criteria, the reject
  reasons, and the average interview minutes (not set: the board shows "—" until 3 interviews finish each day).
- The lobby TV signs in with a `display` account; like every session it lasts 12 hours, so the TV needs signing in each morning.
- Live updates use an in-process event bus: fine for the single office PC; several app instances would need Postgres LISTEN/NOTIFY.
- Purge dates are set but nothing deletes data yet (retention job is Phase 5). No-show and walked-away also get purge dates.
- Panel rows are rooms reused across days (unique room name per tenant); history is kept in `queue_events` and scorecards.
- Wait estimates and the "minutes waiting" timer are approximate by design (position × average ÷ panels).
- "End of day" sends anyone still in a room back to waiting; they stay in progress until HR marks them.

## Phase 3 — PC intake, offers, exports, reports, privacy, Windows install ✅ (2026-11-11)

- [x] **PC-based intake** (no tablets): keyboard-first wizard (Enter = Next, Esc = back with confirm, focus moves to the
      next field), wider desk layout (1366x768 and up), "turn the screen to the candidate" consent wording (English/Hindi)
- [x] Webcam: picker when there are several (remembered per PC), clear messages for blocked / no webcam / unplugged /
      failed with "Try again", upload fallback, frame guard (no blank photos), A4 outline for paper CVs
- [x] CV step: drag-and-drop or choose up to 5 files (PDF, Word .docx, JPEG/PNG/WebP, 8 MB each) plus webcam pages;
      `.docx` checked by its bytes (ZIP + `word/document.xml`), served as a download
- [x] Migration `0004_offers_privacy` (adds only): `offer_status`, offered CTC, joining date, joined on;
      outcomes `offer_declined` and `joined`; rights-request kind `grievance`, due date, requester, resolution
- [x] Offer / joined on the profile (admin, HR, manager): offered → accepted / declined; declined gets purge dates;
      joined only from Selected (not after a declined offer), never in the future; rules in `flow.ts`, unit-tested
- [x] Exports (admin, HR): candidate list with the current filters (Excel or CSV, formula-safe), drive day (summary +
      candidates), joined; each logged in `exports` + audit (kind and row count only)
- [x] `/dashboard/reports` (admin, HR, manager): walk-ins per day, funnel, pass rates by round, sources, selection by
      position, reject reasons, interviewer load, offer / joining figures; all from real rows with "data as of"
- [x] Retention settings (admin): cooling-off, photo and data periods with limits, optional recalculation of existing
      dates, "due in the next 7 days" preview, last deletion run
- [x] Deletion job (in the server, every 30 minutes): removes photos past their date and candidates whose every visit is
      past its date; never joined, talent-pool or recently-visited candidates; re-checks each candidate in its own
      transaction; files removed after commit; one audit row per run (counts only); dry run (`planPurge`) tested first
- [x] `/dashboard/privacy` (admin, HR): log access / correction / erasure / withdrawal / grievance requests by mobile,
      90-day due date, overdue highlighted; access ZIP (data.json + files), correction (intake rules), erasure (typed
      ERASE, refused for joined employees)
- [x] `/dashboard/audit` (admin): filters by action, staff, date; CSV export
- [x] Lobby TV (`display`) sessions last 30 days, staff 12 hours; admin "Sign out everywhere" per user
- [x] `/api/health` (no auth, no personal data: DB, free disk, last backup, version) and the admin "Server status" card
- [x] Start-up (`src/instrumentation.ts`): migrations and seed when `RUN_MIGRATIONS=1` / `SEED_ON_START=1` (set by install.ps1)
- [x] Docker files (written in Phase 3, never run) moved to `deploy/docker/`, marked optional for a future cloud / SaaS
      setup, not used for Simplen and not maintained
- [x] **PERMANENT rule (CLAUDE.md hard rule 13): manual entry by HR always works.** New `e2e/manual-intake.spec.ts`
      types every field by hand, no CV, no webcam (photo through "Upload a photo file instead"), checks every saved
      value and that no request left the server
- [x] `npm run package [-- --version X]` (`scripts/package.mjs`): `release/hirefolios-<version>/` + `.zip` with the
      standalone server, static files, migrations (the seed runs inside the server), the Node.js it was built with
      (`node.exe`, OpenJS-signed), `VERSION.txt` / `release.env`, the Windows scripts, WinSW + Caddy (pinned versions,
      SHA-256 checked) and the docs; no source, no tests, no `.env` (fails if one is there or if a secret from this
      PC's `.env` appears in any file)
- [x] `deploy/windows/install.ps1` (Administrator, safe to re-run): checks Windows / admin / disk / ports 80, 443 and the
      app port; PostgreSQL 16 via winget (or `-PostgresInstaller` offline, EnterpriseDB signature checked) or an existing
      16+ (asks its `postgres` password); own database + login with generated passwords (saved the moment they are
      made); asks the address, HTTPS option and admin email / password; writes `C:\hirefolios\.env` (ACL: SYSTEM,
      Administrators, the service only); uploads in `C:\hirefolios-data\uploads`; services `hirefolios` (WinSW) and
      `hirefolios-caddy`, each as its own virtual account, automatic start, restart on failure; PostgreSQL limited to
      localhost; firewall 80/443 for caddy.exe on private networks only; backup task 6:15 pm Mon-Sat (runs late if the
      PC was off); checks HTTPS and the admin sign-in, then removes the admin password from `.env`
- [x] HTTPS: option B (default) Caddy `tls internal` + `trust-certificate.ps1` per PC (compare the fingerprint, type its
      last 4 characters; `-Remove`); option A Let's Encrypt via Cloudflare DNS (Caddy's official build with the
      Cloudflare module; no published checksum, its SHA-256 is logged); `set-hosts.ps1` per PC + router DNS instructions
- [x] `update.ps1`: checks the release (folder or zip) -> stops -> backs up -> swaps -> starts (migrations) -> health
      check on the new version -> on failure rolls back the app and, if the migrations changed, the database
- [x] `backup.ps1` / `restore.ps1`: pg_dump + uploads archive into a `.partial` folder, checked (`pg_restore --list`,
      `tar -t`, manifest with SHA-256), then renamed; keeps N days (always the newest 3); optional second copy
      (`BACKUP_COPY_DIR`); restore checks checksums, typed RESTORE, stops the app, safety backup (typed CONTINUE if the
      current data cannot be backed up), replaces the database in one transaction, swaps the uploads folder
- [x] `uninstall.ps1`: removes services, task, firewall rule, hosts line, certificate trust and `C:\hirefolios`; keeps
      data, database and backups unless `-RemoveData` / `-RemoveBackups` (typed DELETE); `-RemovePostgreSQL` only if
      install.ps1 installed it; kept settings move to `C:\hirefolios-data\config` for a later reinstall
- [x] `docs/INSTALL.md` rewritten for a non-developer (shopping list, install, each PC, webcam, TV, daily use, backups,
      restore, update, uninstall, troubleshooting); `docs/FIRST-DRIVE-CHECKLIST.md` and CLAUDE.md updated

### Verification (Phase 3 features, before the Windows install work)

- `tsc`, `eslint` clean; `vitest` 127 tests (8 files: flow, retention, reports, exports, files, intake, session, …); production build OK
- Playwright 21/21 with two fake webcams: drive day (4), PC intake (7, incl. keyboard-only registration, webcam
  picker, Word + PDF + webcam CV, plain-http LAN address 192.168.1.7 with uploads), Phase 3 (7: offer → joined,
  filtered Excel / joined CSV, reports figures, retention re-calculation, access ZIP + erase, audit viewer, 30-day TV
  session), staff (3); screenshots at 1440, 1366x768, 1024 (TV 1920x1080) reviewed
- `npm run smoke` 85/85 on localhost, on the LAN address, and on a fresh empty database started the way the Docker image
  starts (`RUN_MIGRATIONS=1`, `SEED_ON_START=1`); includes the deletion job (dry run, real run, re-run) in a throwaway tenant
- QA script 41/41: multi-file / fake `.docx` / 6 files / Excel-as-CV, every role × new pages and APIs, signed out,
  another tenant's ids (offer, correction, erase, update, ZIP → 404), offer rules, privacy edge cases, retention limits,
  end-of-day Excel, health + status card, no webcam, blocked webcam, webcam unplugged mid-capture + Try again, CV limits
- A failed start-up (e.g. migrations) now exits with code 1 instead of serving errors (checked)
- Fixed during testing (logged before fixing): report dates like 30 Feb accepted; "Find" again skipped the lookup;
  CV limit message missing; "No webcam found" while the previous step released the webcam; failed start-up kept serving
  500s; privacy status select not following "Erase now"; "talent pool" label on joined employees; "1 entries";
  install guide wording; smoke test now waits out the sign-in limit when another test run used it

### Verification (Windows install, 2026-11-11, on the dev PC)

- `tsc`, `eslint` clean; vitest 127/127; production build via `npm run package`; `npm run dev:check` 13 pages
- Packaged server (release folder) on a scratch PostgreSQL 16.15: smoke 85/85; Playwright 21 passed, 1 skipped (the
  plain-http LAN test needs the LAN address), including the new manual-only test
- PSScriptAnalyzer 1.24: 0 findings with `deploy/windows/PSScriptAnalyzerSettings.psd1`, which excludes, with reasons,
  Write-Host (interactive console scripts), ShouldProcess on internal helpers, and the plain-text password parameter
  warnings (the value comes from the ACL-protected `.env`)
- Without admin (scratch install folder): backup 15/15 (incl. 5 backups killed mid-run: never a complete-looking broken
  backup, `.partial` refused by restore and cleaned after a day, pruning keeps the newest 3); restore 16/16 (wrong word
  cancels, damaged archive refused, unreadable current data needs CONTINUE, tables of a newer version removed);
  smoke 85/85 after the restore
- **Full install on this PC** (test locations `C:\hirefolios-test*`, address `hf-test.hirefolios.in`, option B), with
  the owner's OK: install (PostgreSQL via winget), re-run after an interrupted install, re-run with nothing asked;
  smoke 85/85 over HTTPS 6 times; Playwright 21 passed over HTTPS with the live (fake) webcam; app / service wrapper /
  Caddy killed -> back by themselves; all services stopped and started in boot order; update to a dummy 0.1.1;
  crashing release -> rolled back (database untouched); release whose migration applies and then fails the health
  check -> rolled back including the database; update from the zip; backup -> all tables dropped and uploads emptied
  -> restore -> counts back, smoke 85/85; scheduled task run as SYSTEM; port 443 taken -> clear message, nothing
  changed; wrong / right `postgres` password; admin password too short / bad email / nothing typed -> clear errors,
  settings unchanged. Final test run: 54 checks passed, 2 failed (issues 19 and 20 below)
- Uninstall + before/after comparison: services, PostgreSQL (program, port 5432), firewall rule, hosts file
  (same SHA-256), Trusted Root (same list), task, test folders, ports 80/443: all back as before; `C:\hirefolios-data`
  untouched. Left until the next restart: the two service accounts' empty profiles, PostgreSQL's empty registry keys,
  and two "Windows PowerShell" firewall rules Windows made for the port-443 test listener (cleanup script for after
  the restart)

### Issues found while testing (logged before fixing; re-tested)

| # | Issue | Severity | Fix |
|---|---|---|---|
| 1 | `next build` copies this PC's `.env` into the standalone output: a release would have carried dev secrets | major | package deletes `app/.env*`; a secret scan fails the package otherwise |
| 2 | Git's GNU `tar` in PATH reads `C:\...` as a remote host: zip and backups failed | blocker | always `%SystemRoot%\System32\tar.exe` |
| 3 | ESLint / tsc scanned `release/` (1,136 errors) | minor | ignored / excluded |
| 4 | Restore stopped when the current data could not be backed up (the usual reason to restore) | blocker | warn, typed CONTINUE |
| 5 | Restore took its safety backup before stopping the app | minor | stop first |
| 6 | After a restore the status card lost the last-backup time | minor | `.last-backup` carried over |
| 7 | A backup killed while another waited: `AbandonedMutexException` | minor | treated as acquired |
| 8 | `-ServiceName ""` impossible from a command line (PowerShell 5.1 drops empty arguments) | major | `-NoService` switch |
| 9 | A wrong `-PostgresSuperuserPassword` fell through to a prompt (an unattended install would hang) | minor | clear error |
| 10 | `Read-Host` returns null without console input: install crashed at the "network is Public" question | major | null-safe `Read-Answer` everywhere |
| 11 | `$PSScriptRoot` is empty in `param()` defaults under `-File`: update / backup / restore and the scheduled backup failed without `-InstallDir` | blocker | default set in the script body |
| 12 | Generated secrets (PostgreSQL superuser, DB login) were saved only at the end: an install that stopped half way lost them | blocker | saved to `.env` before they are used |
| 13 | The zip had a top folder: "Extract All" made `hirefolios-0.1.0\hirefolios-0.1.0` and the guide's first command failed | major | zip contents at its root |
| 14 | Uninstall stopped half way: a service profile is "in use" right after the service stops | major | at the end, retried, never fatal |
| 15 | `-ConfirmWords A,B` arrives as one string under `-File` | minor | split on commas |
| 16 | PostgreSQL's uninstaller leaves its folder and empty registry keys | minor | removed when install.ps1 installed it (folder: re-tested; registry part written after the last run) |
| 17 | Windows PowerShell 5.1 on older Windows 10 may offer only TLS 1.0 | minor (preventive) | TLS 1.2 enabled in common.ps1 |
| 18 | PSScriptAnalyzer: unused variable, plural nouns; CLAUDE.md command block had broken characters | minor | fixed |
| 19 | A password passed as `-AdminPassword` on a command line ends up in the install log header (Administrators-only folder) | major | `-AdminPassword` and `-PostgresSuperuserPassword` removed (passwords only at the masked prompt); install.ps1 ends by scanning every file in `logs\` for each secret in `.env` and the admin password, and replaces any hit by `[removed]` (unit check 6/6; full install not re-run) |
| 20 | (test check) "data kept" compared audit row counts; the deletion job adds an audit row at every start | none | not a product issue |

### Known issues / left open after Phase 3

- **Left for the office PC** (could not be tested on the dev PC): a real restart / power cut (services were killed,
  stopped and started, not rebooted); other PCs on the LAN (`set-hosts.ps1`, `trust-certificate.ps1 -Server`, the
  webcam from the HR desk PC over HTTPS; the dev PC's Wi-Fi is a Public network, so the Private-only firewall rule was
  not exercised); a person typing at the prompts (masked password, mismatch retry; tested with parameters and empty
  input); `-PostgresInstaller` without internet; option A (no Cloudflare token); a real USB drive as `BACKUP_COPY_DIR`.
- Uninstall leaves the two service accounts' empty Windows profiles (`C:\Windows\ServiceProfiles\hirefolios*`) until
  the next restart (Windows holds them); its warning prints the one-line command to remove them afterwards.
- A rollback restores the database from the pre-update backup only when the migrations changed; files the failed
  version's deletion job removed in that minute are not put back (their rows are purged again anyway).
- **To confirm with Simplen:** retention periods (defaults: 90-day cooling-off, photos 180 days, data 365 days), who
  answers rights requests. The privacy notice does not yet name a contact for requests and complaints; add one
  (and bump `NOTICE_VERSION`) once Simplen decides.
- The deletion job runs inside the app server; if the server is off for days, it catches up on the next start.
- Erasure keeps the audit trail (ids only). Excel / CSV files already downloaded are outside the system and must be
  deleted by hand.
- Old `.doc` (Word 97–2003) files are refused; save them as `.docx` or PDF first.
- A Word CV is downloaded, not shown in the browser (no viewer runs offline).
- Still open from earlier phases: `npm audit` findings in build tools (fix needs Next 16), staff emails unique across
  tenants, in-memory sign-in rate limit, staff can rename themselves via `update-user`, in-process live-update bus.

### Known issues → fixed (after Phase 3)

- **`next dev` failed on every page** with `UnhandledSchemeError: Reading from "node:crypto"` (production builds were
  fine). Chain: `src/instrumentation.ts` → `src/lib/boot.ts` → `drizzle-orm/postgres-js/migrator` → `drizzle-orm/migrator`
  → `node:crypto`, compiled for the **edge** runtime too: the `if (NEXT_RUNTIME !== "nodejs") return;` early return
  does not stop webpack from following the dynamic import after it. Fixed: `register()` only does
  `if (process.env.NEXT_RUNTIME === "nodejs") await import("./instrumentation-node")`, and all start-up work moved
  to `src/instrumentation-node.ts` (was `boot.ts`). Every server-only module (`src/db/index.ts`, `seed-core.ts` and the
  db / node / auth libs in `src/lib`) now starts with `import "server-only"`, so a client component importing one
  fails at compile time with a clear message (checked). `tsx` scripts run with `--conditions=react-server` and vitest
  aliases `server-only` to its empty module. New `npm run dev:check` starts `next dev`, signs in as the seed admin,
  loads 13 key pages and fails on build errors, 5xx, or the deletion job not starting exactly once (it fails on the
  old `instrumentation.ts`).

## Phase 3.5 — No hard-coding, real dev database, office compatibility ✅ (2026-11-12)

- [x] **Hard-coded audit** of `src/` (lists, labels, numbers, company names, ports, paths, URLs, time zones, limits): every
      business value moved to the database, every machine value to `.env`; what stays in code is documented (enum labels,
      SSE retry, JPEG size caps, the IST constant, the product name in `brand.ts`, the seed source `options.ts`)
- [x] Migration `0005_lists_notice_company` (adds only; one data fix: the unused seeded token prefix `SB` → `A`, which
      tokens always showed): `option_items`, `privacy_notices` (+ `consents.notice_id`), company columns on `tenants`
- [x] **Lists in the database** per tenant (certifications, coding specialties, EHR / PM software, education, notice
      periods, sources, languages): label, in use, order, "sample" mark; seeded from `options.ts` the first time a tenant
      needs them. **Settings → Lists**: add, rename, reorder, retire (never delete); audited (ids + list only). Intake,
      intake prefill, search filters (retired items still offered, marked), job required certifications and the profile /
      interview notice labels all read the database; the server validates against the active items
- [x] **Privacy notice versions** per tenant: EN + HI templates with `{company} {photoDays} {dataDays} {contact}`, effective
      date, draft / active / retired, contact person (name + email / phone, required to publish). **Settings → Privacy
      notice**: start a draft from the version in use, edit, preview EN / HI, publish (old version read-only), discard.
      Intake shows the active version; consents keep `notice_version` and `notice_id`. The starting text is exactly the old
      `draft-2026-11-10`, so earlier consents still name the text they were shown
- [x] **Company profile**: name, short name, token prefix (tokens `<prefix>-001`), office address, time zone (stored; IST
      only for now), logo (PNG / JPEG / WebP by bytes, 1 MB, never SVG; `GET /api/company/logo` for signed-in staff of
      the tenant, TV included). **Settings → Company**. Shown in the header, on the lobby TV, in the notice and in Excel
      exports (workbook company, print header, a "Company" sheet with the logo)
- [x] **Configuration**: `src/lib/config.ts` zod-checks every machine value at start-up (DATABASE_URL, PORT, HOSTNAME,
      UPLOAD_DIR, BACKUP_DIR, BACKUP_STATUS_FILE, BETTER_AUTH_URL / SECRET / TRUSTED_ORIGINS, STAFF_SESSION_HOURS,
      DISPLAY_SESSION_DAYS, MAX_UPLOAD_MB, MAX_CV_FILES, MAX_CV_PAGES, PURGE_JOB, PURGE_INTERVAL_MINUTES, OFFICE_HOURS,
      RUN_MIGRATIONS, MIGRATIONS_DIR, SEED_ON_START, APP_VERSION); a bad value stops the server naming the variable.
      Documented in `.env.example` and docs/INSTALL.md section 17. The deletion job can wait outside office hours
- [x] **Version pinning**: `deploy/windows/versions.json` (Node.js 24, PostgreSQL 16, Caddy 2.11.9, WinSW 2.12.0 with
      SHA-256) read by install / update / check-machine (common.ps1), `npm run package`, the app's start-up check and a unit
      test that keeps `package.json` engines in step. The app refuses another Node.js or PostgreSQL major with a plain
      message; update.ps1 refuses a release whose pins do not match the PC
- [x] **Demo data** only on request: `npm run demo:seed` (separate "demo" tenant, 12 "Sample candidate NN", demo admin
      with DEMO_ADMIN_PASSWORD from .env), `npm run demo:clear`; refuses NODE_ENV=production; not in releases
- [x] **Permanent dev database**: PostgreSQL 16.15 (winget, same package as the office) as service `postgresql-x64-16`,
      automatic, localhost:5432, database + login `hirefolios_dev` (passwords only in .env), via `scripts/dev-postgres.ps1`;
      `npm run db:check`
- [x] **Office compatibility**: `deploy/windows/check-machine.ps1` (no admin, changes nothing; PASS / WARN / FAIL with the
      fix; report file on the Desktop); "please use Chrome or Edge" banner for other browsers; `npm run lint:ps`
      (PowerShell 5.1 parse, `"$name:"` traps, ASCII, PSScriptAnalyzer)
- [x] Docs: INSTALL.md step 0 (check-machine), Settings to fill in before going live, settings-file reference;
      first-drive checklist; CLAUDE.md (patterns, dev database, commands)

### Verification (Phase 3.5, against the permanent local PostgreSQL 16.15)

- `tsc`, `eslint` clean; vitest 161/161 (new: config errors per variable, office hours, pinned versions, browser rule,
  retired / renamed list items, notice rendering and publish checks); `npm run db:check` 4/4; production build and
  `npm run package` (2,251 files, no source / env files, 4 secrets checked); `npm run dev:check` 16 pages
- `npm run smoke` 85/85; Playwright 27 passed, 1 skipped (plain-http LAN address) in Chrome 157, twice in a row, incl. the
  new settings-data spec (admin renames a certification, adds an EHR, retires a source and a certification, moves an
  item; intake, server validation, search filters, profile and prefill follow; publishes a Hindi notice fix with a contact;
  old consent keeps its version; company name / short name / prefix `T` / logo in header, TV, token `T-001` and Excel; SVG
  logo refused; another tenant's item hidden and its update → 404) and the browsers spec; Edge 157: 7 passed
- Real server start-ups (11/11): missing variables, relative UPLOAD_DIR, non-postgres URL, bad session hours, wrong
  password (reason shown, password never printed), PostgreSQL not running → each stops with a named reason; fresh empty
  database → 6 migrations, 83 list items, starting notice, prefix A; PostgreSQL restarted, stopped (health 503, sign-in
  page still loads) and started again while the app runs → it recovers by itself (scratch PostgreSQL 16 cluster, no admin)
- `check-machine.ps1` on this laptop: 0 FAIL, 3 WARN (Public Wi-Fi, DHCP address, Wi-Fi instead of a cable); PSScriptAnalyzer
  0 findings on 11 scripts (positional-parameter rule excluded for the report helper, reason in the settings file)
- Screenshots of Settings → Lists, Privacy notice, Company and intake details at 1440, 1366x768, 1024 reviewed (outside the repo)

### Issues found while testing (logged before fixing; re-tested)

| # | Issue | Severity | Fix |
|---|---|---|---|
| 1 | A `.env` with no UPLOAD_DIR line at all passed the check (zod skips a missing key whose schema is optional-like) | major | plain required string; unit test |
| 2 | Wrong DATABASE_URL password: start-up said "Failed query: select ..." (drizzle's wrapper), not why | major | message from the driver error |
| 3 | PostgreSQL down: the reason was empty (refused on ::1 and 127.0.0.1 = AggregateError with no message) | minor | inner error / code used |
| 4 | check-machine.ps1 did not parse: `"$pgMajor:"` read as a drive variable (the trap fixed before, repeated) | blocker | `${pgMajor}:`; new `npm run lint:ps` catches the pattern in every script |
| 5 | Product / company name, domain and a path written in code messages (start-up error, config examples, two hints) | minor | `brand.name`, neutral examples, "your HR team" |
| 6 | Settings → Lists: after renaming, the row remounted and the "Saved." message vanished | minor | rows keyed by id |
| 7 | Notice editor preview stayed in English while editing Hindi | minor | preview follows the edit language |
| 8 | Header wrapped to two rows at 1366 / 1024 with the new company block | minor | company name under the product name, logo beside |
| 9 | After publishing a notice the confirmation disappeared with the editor | minor | "In use at intake: <version> since <date>" always shown |
| 10 | Release secret scan checked 3 named .env keys (not DEV_PG_SUPERUSER_PASSWORD / DEMO_ADMIN_PASSWORD) | minor | every SECRET / PASSWORD / TOKEN / KEY value |
| 11 | e2e cleanups did not remove the per-tenant lists / notice: FK error, 2 test tenants left in the dev database | minor (tests) | cleanups updated, leftovers removed |
| 12 | check-machine printed "C::" | minor | wording |

### Known issues / left open after Phase 3.5

- **Simplen must confirm in Settings before going live:** Company (name, short name, token prefix, address, logo);
  Lists (all seven, marked Sample); Privacy notice (legal check of EN / HI, native Hindi check, contact person, publish);
  plus the jobs, rounds, reject reasons and retention periods from earlier phases.
- Time zone is stored per tenant but the app runs on IST only (hard rule 7); per-tenant zones arrive with the SaaS phase.
- Renaming a list item does not rewrite older candidates (they keep the wording they were saved with; search still finds
  them by full text, and retired items stay in the filters).
- Browser support was tested on Chrome 157, Edge 157 and Playwright's Chromium 158; an older Chrome / Edge major was not
  available offline. The banner lets Chromium browsers ≥ 120 through and warns on Firefox / Safari / older.
- The Node.js / PostgreSQL major guard was tested with unit tests (no second Node or PostgreSQL major on this laptop).
- Restarting the permanent dev PostgreSQL *service* needs admin; the same restart / stop / start behaviour was tested on a
  scratch PostgreSQL 16 cluster.
- The headless fake webcam still fails to start now and then (once in the full suite here); the intake test then uses the
  upload fallback or fails at the webcam picker; a re-run passes.
- Still open from earlier phases: office-PC-only checks (reboot, LAN, real webcam), `npm audit` items in build tools,
  staff emails unique across tenants, in-memory sign-in rate limit, `update-user` rename, in-process live-update bus.

## Phase 3.6 — Candidate 360 + rediscovery ✅ (2026-11-13, spec: docs/REDISCOVERY.md, HR guide: docs/HR-GUIDE-REDISCOVERY.md)

- [x] **A** — spec (`docs/REDISCOVERY.md`); migration `0006_rediscovery` (adds only, backfills reason / visit categories;
      backfill checked on the dev database with a throwaway tenant); `tenant_settings` + Settings → Rediscovery (sample
      values, limits, audited); reject categories + rediscovery tags as Settings → Lists (codes + kinds; system tags can't be
      retired); category per reject reason (editor column); category + cost figures on interview reject, manager override and
      declined offer; other offers in hand (intake "More details", profile, history); hiring summary engine
      (`src/lib/rediscovery/summary.ts`) + `GET /api/candidates/[id]/summary`; permissions `rediscovery`, `contactUnblock`
- [x] **B** — tags (history, notes, remove with a note), suggestion rules (`suggest.ts`: Good but high cost, near-miss; inclusive
      threshold; never joined / Do not rehire / skill rejections / no scores), accept / dismiss (remembered per decision),
      `/dashboard/suggestions`, HR-only Do not rehire warning at intake lookup, score change between visits (`trend.ts`), profile
      Summary card (summary line, visits at a glance, tags, suggestions); e2e `rediscovery.spec.ts`
- [x] **C** — header quick-look (HR / manager / admin; typo-tolerant names, 4+ mobile digits, 8 rows with summary line, score
      change, tags; "/" focus, arrows, Enter, Esc; combobox ARIA; `GET /api/quicklook`), trigram index on mobile, profile Summary card
      (who they are, visits at a glance, score change, data kept / deletes on), `scripts/perf-rediscovery.ts` (10k candidates:
      quick-look 108 ms typo name, 100 ms 2 letters, 12 ms 4 digits)
- [x] **D** — contact log (Call `tel:+91`, WhatsApp `wa.me` click-to-chat with EN / HI templates, Mark contacted; purpose,
      outcome, note), soft cooling warning (IST days), WhatsApp only with consent, Do not contact (admin clears with a note),
      call-backs (default date = decision + notice days, `/dashboard/callbacks`, dashboard card, snooze / done, quick-look chip),
      consent recorded after the visit / renewed / withdrawn (deletion dates cleared / restarted from the withdrawal day), talent
      pool keep period in the deletion job (`planPurge` + `candidateErasable`), Settings dry run of pool candidates expiring in
      30 days
- [x] **E** — `/dashboard/pool` (tagged people; 15 URL filters, 4 sorts, 25 per page, Do not contact hidden unless asked,
      withdrawn consent never shown, Excel export), `/dashboard/bulk` (sources, always-excluded counts, transparent ranking
      `rank.ts` with weights from Settings, "why" per row, "already in push X"), hiring pushes (`/dashboard/pushes`, per-person
      status, progress, contact with purpose bulk push, Excel export), set-based base query (10k candidates: pool 99–229 ms,
      bulk 324 ms)
- [x] **F** — joining-risk hints (`risk.ts`; profile, drive board Selected list, `/dashboard/joining`; codes saved with the offer),
      Reports → Rediscovery (why not hired by category / position, cost gap, pool by tag, suggestions accepted vs dismissed,
      call-backs, push funnel, hints vs outcome), demo seed (cost rejections, near-miss, returning candidate, call-backs due,
      offer with hints, push), docs (`REDISCOVERY.md` final, `HR-GUIDE-REDISCOVERY.md`, CLAUDE.md, first-drive checklist)

### Verification (Phase 3.6, permanent dev PostgreSQL 16.15, 2026-11-12/13)

- `tsc`, `eslint` clean; vitest **212/212** (51 new: summary, categories, cost gap, settings limits, suggestions incl. 3.49 / 3.5,
  dismiss → new decision, score change, cooling 29 / 30 / 31, templates EN / HI, call-back dates, keep period, ranking, risk
  hints, intake other offer)
- `npm run smoke` **166/166** on `next dev`, **164/164** on the production build, **165/165** on a **fresh empty database**
  (throwaway PostgreSQL 16 cluster made with initdb in the session folder, port 5433, started with `RUN_MIGRATIONS=1
  SEED_ON_START=1`: 7 migrations, seed with reason categories; cluster deleted afterwards). The count varies by 1–2 because
  two checks only run when the run's data has a matching candidate
- Migration backfill checked on the dev database: throwaway tenant with sample + custom + deleted reasons and rejected /
  no-show / walked-away / selected / open visits added before `db:migrate`, every reason and visit got the expected category
- Playwright **full suite 35 passed, 1 skipped** (plain-http LAN test) in Chrome on the production build; one later run lost
  Chrome at launch on its first test (environment; re-run passed); `e2e/rediscovery.spec.ts` **9/9** in Chrome and Edge,
  `browsers.spec` 2/2 in Chrome and Edge (no sideways scroll on the 7 new pages)
- `npm run dev:check` 24 pages (8 new); `npm run db:check` 4/4; `npm run lint:ps` 11 scripts (PSScriptAnalyzer module not
  installed on this PC, skipped by the script); `npm run package` → `release/hirefolios-0.1.0` + zip, 2,315 files, no source /
  env files, 4 secrets checked
- **10,000 sample candidates** (`scripts/perf-rediscovery.ts`, 20,001 visits, 2,500 tags, throwaway tenant deleted after):
  quick-look 34–108 ms (typo name), 32–142 ms (2 letters), 5–17 ms (4 digits); pool 99–229 ms; bulk list 324 ms
- Demo data: `npm run demo:seed` (with a throwaway password) → 20 candidates, 21 visits, tags, 2 call-backs due, an offer with 4
  risk hints, a push; then `npm run demo:clear` (no demo tenant left)
- Screenshots at 1440, 1366x768, 1024 reviewed (session folder, not the repo)

### Issues found while building and testing (logged before fixing; re-tested)

| # | Issue | Severity | Cause | Fix | Re-test |
|---|---|---|---|---|---|
| 1 | Quick-look by mobile digits: 500 "ORDER BY position 0" | major | constant `0` as sort key | typed constant | e2e + smoke pass |
| 2 | Bulk list / Save push: 500 "text >= date" | blocker | last visit compared as text | cast to date | smoke + e2e pass |
| 3 | Bulk list 1.27–1.5 s on 10k candidates (target < 1 s) | major | 7 correlated sub-queries per candidate | one set-based query per table; sources / exclusions before summaries | 324 ms |
| 4 | Weak in-budget person outranked a strong one 7 % over budget | major | over-budget part dropped to ≤ 0.5 at once and to 0 at the limit | slightly over falls 1 → 0.5 at the limit, beyond is left out | unit test |
| 5 | Saving one Settings section left the other keys without rows | minor | save did not seed defaults | seed first | smoke |
| 6 | Quick-look list ran off the left edge at 1024 | minor | right-anchored dropdown when the header wraps | left-anchored below 1280 px | screenshot |
| 7 | "Add a tag" named both the form and the select | minor (a11y) | duplicate accessible name | form renamed "New tag" | e2e |
| 8 | Interviewer's view showed the cost figures (asked vs budget) | major (privacy) | summary line used them for every viewer | figures withheld without the `rediscovery` permission (profile + API) | smoke |
| 9 | Smoke clean-up failed once exports existed | minor (tests) | `exports` rows not deleted | added | smoke |
| 10 | Browser tests flaky against `next dev` (first compile > 5 s) | none (test setup) | on-demand compiling | e2e run on the production build | 9/9 |

### Known issues / left open after Phase 3.6

- **Simplen must confirm before relying on it:** Settings → Rediscovery (every value is "Sample"), Settings → Lists → Reject
  categories (and which are skill reasons) and Rediscovery tags, the category of each reject reason, the six WhatsApp messages
  (Hindi by a native speaker). Defaults and texts: docs/REDISCOVERY.md.
- ~~The header now wraps to two rows at 1366 for HR and three at 1024 for admins.~~ Fixed below (one-row header).
- At 10,000 candidates PostgreSQL scans `candidates` instead of using the trigram indexes (faster at that size); they are used
  on larger tables. The suggestions page looks at the 300 most recent decisions (comment in the code).
- Risk hints are saved with an offer from Phase 3.6 on; earlier offers have none, so "hints vs outcome" starts empty.
- Loading Settings → Rediscovery / Lists or any profile seeds the sample settings and the two new lists for that tenant (same as
  the Phase 3.5 lists); the dev tenant got them during the browser tests.
- A candidate erased by retention or a rights request loses tags, contact log, call-backs, other offers and push rows with them
  (by design); a later walk-in starts fresh, including Do not contact.
- Still open from earlier phases: office-PC-only checks (reboot, LAN, real webcam), `npm audit` items in build tools, staff
  emails unique across tenants, in-memory sign-in rate limit, `update-user` rename, in-process live-update bus.

## Fix — one-row header with grouped menus ✅ (2026-11-13)

- [x] Header on **one row** at 1440, 1366x768 and 1024 for admin, HR, manager and interviewer (checked by `e2e/header.spec.ts`:
      row height, every item on one band, no overlaps, no sideways scroll), with the longest company short name (30 characters)
      and a 60-character staff name
- [x] Each role keeps its most used links visible; the rest moved into menus (nothing removed, permissions unchanged):

| Role | Visible links | Rediscovery ▾ | Second menu |
|---|---|---|---|
| Admin | Candidates · + New candidate · Drive | Pool · Bulk hiring · Hiring pushes · Suggestions · Call-backs · Joining soon | **Admin ▾**: Interview · Reports · Privacy · Settings · Staff · Audit |
| HR | + New candidate · Drive · Candidates | same six | **More ▾**: Reports · Privacy |
| Manager | Candidates · Drive · Reports | same six | **More ▾**: Interview |
| Interviewer | Interview | — | — |

- [x] Rediscovery pages keep their own tab bar too; "Pushes" is called "Hiring pushes" in the menu
- [x] Quick-look: a box from 1280 px wide, a search button below that (click or "/" opens the box; Esc folds it)
- [x] Right side: company logo + short name (truncated, full name on hover), then the account menu (name · role, truncated with
      the full text on hover) holding **Change password** and **Sign out** (both moved from the header row into this menu)
- [x] Menus (`src/components/nav-menu.tsx`): button with `aria-haspopup` / `aria-expanded`; Enter, Space or ↓ opens on the first
      item, ↑ on the last; ↑ ↓ Home End move (wrapping); Esc closes and returns focus; Tab, focus leaving or a click outside
      closes; one menu open at a time; the menu button lights up on its pages; menus close after navigating
- [x] Tests updated, not weakened: `staff.spec` opens Admin ▾ → Staff and the account menu → Sign out; the HR check now also
      asserts there is no Admin menu and no Staff item in More ▾
- [x] Verified: tsc, lint, vitest 212/212, `npm run dev:check` 24 pages, Playwright full suite **45 passed, 1 skipped** (LAN) in
      Chrome on the production build; `header.spec` + `browsers.spec` 11/11 in Edge

### Issues found while testing (logged before fixing; re-tested)

| # | Issue | Severity | Fix |
|---|---|---|---|
| 1 | Overlap check flagged the right-hand group against its own children | none (test) | check compares leaf items only and names the overlapping pair |
| 2 | A 60-character staff name showed in full when there was room (interviewer), taking ~400 px | minor | name capped at 9–12 rem, truncated, full name on hover |
| 3 | `Admin` button selector also matched the account menu of an admin ("…, Admin: account menu") | none (test) | exact names |
| 4 | Tab pressed on a just-opened menu's button (before focus reached the first item) left the menu open | minor (a11y) | menu closes whenever focus leaves the button and its items |

## Phase 5 — AWS-ready (no deploy yet) ✅ (2026-11-14, guide: docs/DEPLOY-AWS.md)

The same app now runs either on the office PC (unchanged: `STORAGE_DRIVER=local`, `DB_SSL=disable`, two-factor optional) or on
AWS Mumbai (container + managed PostgreSQL 16 + private S3). No AWS account was used: S3 was tested against Versity Gateway
1.11.0 (S3-compatible, run locally; MinIO's downloads were gone), the managed database against local PostgreSQL 16 clusters
(one with TLS and a throwaway CA).

- [x] **Storage** — `src/lib/storage.ts` (local + S3 drivers: put / get / stream / delete / list / signed URLs / check); keys
      `<tenant>/<candidate>/<file>`; SSE-S3 by default; files streamed after login + tenant checks, or (opt-in
      `S3_SIGNED_URLS=on`) a 10–900 s signed link; intake rolls back stored files on failure and answers 503 with a clear
      message when storage is unreachable; deletion job, rights ZIP, exports, logo and demo data through `storage()`;
      `npm run files:to-s3` (dry run → `--apply`, read-back SHA-256, re-runnable)
- [x] **Database** — `DB_SSL` disable / require / verify-full (+ CA file), `DB_POOL_MAX` (10), migrations + seed under an
      advisory lock, pg_trgm check, `db:check` reports TLS and pool vs `max_connections`
- [x] **Container** — supported `deploy/docker/Dockerfile` (non-root, healthcheck, pg_dump 16, tools bundled) and
      `docker-compose.aws.yml` (app read-only + Caddy 2.11.9 / Let's Encrypt; `local-test` profile); JSON logs (`LOG_FORMAT`)
- [x] **Security** — two-factor sign-in (TOTP + 10 recovery codes; required for `TWO_FACTOR_REQUIRED_ROLES`, `admin,hr` on AWS;
      admin reset), sign-in limit per address (`SIGN_IN_LIMIT` 20/60, stored in the database), account lockout (5 wrong
      passwords → 15 min, from any address, audited, admin unlock), API limit per person (600/min), optional office IP
      allow-list with the TV limited to it, nonce CSP + HSTS + frame-ancestors none + referrer / permissions policies, secure
      cookies behind HTTPS, password change / admin reset / "sign out everywhere" end other sessions; migration `0007_security`
- [x] **Backups** — nightly `pg_dump` → AES-256-GCM → `BACKUP_BUCKET` (`daily/`, `monthly/`, `status/`), restore with checksum
      check (`npm run backup:s3 -- --restore latest --yes`); lifecycle 30 daily / 12 monthly and uploads versioning in the guide
- [x] **Health** — `/api/health` + status card: database, storage, disk, last backup (S3 status), 503 when unhealthy
- [x] **Docs** — `docs/DEPLOY-AWS.md` (Lightsail / EC2 + RDS, IAM policy, buckets, SSM, backups, alarms, updates, rollback,
      costs to verify, go-live checklist, SESS separate); INSTALL.md "two ways"; CLAUDE.md; `deploy/docker/README.md`

### Verification (Phase 5, dev PC, 2026-11-14)

| Check | Local storage | S3 (Versity Gateway) |
|---|---|---|
| `tsc`, `eslint`, `npm run lint:ps` (11 scripts) | clean | — |
| vitest | **223/223** (11 new in `phase5.test.ts`) | — |
| `npm run smoke` (production build) | **166/166** | **166/166**; fresh stack with signed links **168/168** |
| Playwright full suite (Chrome, production build) | **52 passed, 3 skipped** (final build; LAN test + two that need their own server) | first run **52 passed, 2 skipped**; final build: 48 passed + `intake.spec` "full PC intake" failing at the webcam in 3 of 5 runs (known issue below); the rest of `intake.spec` **6/6** in separate S3 runs |
| `e2e/security.spec.ts` direct to the app | 7 passed, 1 skipped (required 2FA: own run) | — |
| `e2e/security.spec.ts` through Caddy HTTPS (`tls internal`) | — | **7 passed**, 2 skipped (need address spoofing / own run); required two-factor run **1/1** |
| `npm run db:check` | 5/5 PASS + INFO (no TLS on this PC) | TLS: require PASS, verify-full PASS, wrong CA refused |
| `npm run dev:check` | **24 pages**, no build errors | — |
| `npm run package` | `release/hirefolios-0.1.0` + zip (70 MB), 2,429 files incl. `app/tools/*.js`, no source / env files, 4 secrets checked | — |

- **Fresh deploy from zero** (empty database on a TLS cluster, `DB_SSL=verify-full`, S3, only the documented settings): two
  instances started at the same moment → one set of 8 migrations, one tenant, one admin, 7 stages; all 15 connections TLS
- **Backup → wipe → restore**: the server's scheduler made the nightly backup by itself (with the monthly copy); a restore into
  two scratch databases matched (35/35 tables); after dropping everything, the restore brought back 35/35 tables with the same
  counts and `db:check` passed on it; without `--yes` it refuses; a wrong key is refused before `pg_restore`
- **Files migration**: dry run 5 files → `--apply` 5 copied and verified by SHA-256 → re-run 0 to copy, 5 already there
- **Signed links**: `no-store` redirect, link expires after `S3_SIGNED_URL_SECONDS` (403 after 12 s with 10 s); signed out 401,
  another tenant 404, interviewer only for assigned candidates
- **S3 down during intake**: health 503 "degraded"; intake shows "nothing was saved … press Save again", typed data kept, no
  candidate / visit / file row, logged with the error code only
- **Database restarted mid-drive**: health 503 and pages 500 while down, server stays up; back to 200 within 1 s of the
  restart with the same session
- **Slow upload** (2 MB at 20 KB/s, 97 s) through Caddy: received in full, no time-out
- **Wrong passwords from 6 addresses**: account locked after 5 (audit `auth.lockout` with counts only); right password refused
  while locked
- **Copied session cookie** after sign-out: 401; a faked `X-Forwarded-For` behind Caddy is replaced with the real address
- **Container**: Dockerfile + compose written, YAML parsed, Caddyfile validated with Caddy 2.11.9 (email and `internal`);
  **not built or run** (no Docker Desktop on this PC, as agreed)
- No test secret (S3 keys, database passwords, auth secrets) in any changed file; logs checked for keys / passwords

### Issues found while testing (logged before fixing; re-tested)

| # | Issue | Severity | Cause | Fix | Re-test |
|---|---|---|---|---|---|
| 1 | S3 test server refuses the SSE header (`NotImplemented`) | none (test server) | Versity Gateway does not do SSE | S3 runs use `S3_SSE=none`; AWS encrypts by default too; listed under "needs AWS" | — |
| 2 | Guide's `node scripts/backup-s3.js` did not exist in the image or release | major (ops) | scripts are TypeScript run by tsx | `scripts/build-tools.mjs` (postbuild) bundles `tools/backup-s3.js` and `tools/migrate-files-to-s3.js` | both run from `.next-verify/standalone/tools` |
| 3 | e2e sign-ins hit "Too many attempts" (3 tests) | none (test) | helper paced for Better Auth's 3/10 s; the 20/60 window only resets after a full idle minute | helper paces to `SIGN_IN_LIMIT`; dedicated 429 test added | full suite green |
| 4 | JSON log line `backup.scheduled` showed `"time":"02:30"` instead of the timestamp | minor | a field named `time` overwrote the log time | logger puts its own fields last; field renamed `at` | log checked |
| 5 | `backup.ts` hard-coded `Asia/Kolkata` | minor (rule 7) | new code | uses `APP_TIME_ZONE` | unit tests |
| 6 | Wrong backup key gave "Unsupported state…" and could leave partial plaintext | minor | raw crypto error | clear message; partial output deleted | unit test checks both |
| 7 | Fresh instances stopped: "Can't find meta/_journal.json" | none (test setup) | `.next-verify/standalone` has no `drizzle/` (release and image do; Dockerfile sets `MIGRATIONS_DIR`) | `MIGRATIONS_DIR` in the test settings | start-up refused clearly, then passed |
| 8 | PostgreSQL NOTICEs printed as multi-line objects, breaking JSON logs | minor | postgres.js default `onnotice` | `onnotice` off in `dbOptions` | fresh start log |
| 9 | Signed-link redirect lost `referrer-policy` (and the middleware headers) | none | Next.js keeps only some headers on a route's 302 | dead header removed; no Referer reaches S3 anyway (pages are `same-origin`) | smoke 168/168 |
| 10 | Compose `local-test` S3 would refuse `ap-south-1` requests | major (test profile) | gateway defaults to `us-east-1` (seen locally) | `--region ap-south-1` + bucket note | YAML parsed |
| 11 | The `## Phase 4 — next` heading of this file was lost in the header-fix commit | minor (docs) | edit slip | heading restored | — |
| 12 | Intake 500 with a raw error when storage is unreachable; S3 calls had no time-out | major | errors passed through; SDK default has none | 503 with an HR message; connect 5 s / request 30 s; a file key is recorded before its upload so a timed-out upload is rolled back too | S3-down test |
| 13 | Security spec sign-in got "Too many attempts" right after `npm run smoke` | none (test) | its own sign-in step had no retry | one shared `submitSignIn` (waits for the response; on 429 waits the window, presses again) | spec green after smoke |
| 14 | `dev:check` failed "deletion job scheduled 0 times" | none (check) | it looked for the old log text | counts `retention.scheduled` | 24 pages pass |

### Known issues / left open after Phase 5

- Needs a real AWS account (docs/DEPLOY-AWS.md section 15): Lightsail PostgreSQL 16 + pg_trgm in Mumbai, verify-full with the
  RDS CA bundle, SSE-S3 headers, the IAM policy being enough, lifecycle rules, instance role on EC2, Let's Encrypt, alarms
- The container image has never been built or run (no Docker Desktop on the dev PC)
- An S3 outage blocks intake (the photo is required) until storage is back; the health check and alarms report it
- `npm audit`: 8 advisories, none in Phase 5 additions, all accepted for now — postcss inside Next.js (build-time CSS of our own
  files; fix needs Next 16), uuid inside exceljs (only v3/v5/v6 with a buffer, not used that way), esbuild via drizzle-kit
  (its dev server, not used)
- The per-person API limit is in memory per instance (two instances each allow 600/min); sign-in limits and lockouts are in
  the database and shared
- Older hard-coded `Asia/Kolkata` in SQL (`purge.ts`, `rediscovery/data.ts`) and `dashboard/bulk/page.tsx` predate Phase 5
- The Phase 3 Docker files in `deploy/docker/` are marked superseded, not deleted (ask before deleting)
- `intake.spec` "full PC intake": Chrome's fake webcam sometimes does not start ("would not start … upload fallback") and then
  lists no webcam at the photo step, so the picker check fails. Not deterministic (same command failed, then passed); seen in
  3 of 5 full S3 runs and 0 of 4 local runs, also in Playwright's Chromium; passes on its own on both drivers. The camera
  code (browser-only `getUserMedia`) is unchanged since Phase 3; cause not found. Re-check on a real webcam and in the next
  phase's S3 runs before relying on the S3 suite as a gate

## QA review Dec 2026 (2026-12-02, report only — nothing fixed)

External click-by-click review in a real (headed) Chrome, every role at once, demo tenant only: **docs/QA-REVIEW-2026-12.md**
(coverage: `qa/coverage.csv`; screenshots in the gitignored `qa/screenshots/`).

- Verdict: **ready for a Simplen pilot with fixes**. 54 findings: **0 Blocker, 7 Major**, 34 Minor, 4 Cosmetic, 9 Suggestion.
- Majors: QA-001 / QA-002 / QA-003 (same person registered twice the same day — sequentially or by two desks at once —
  and the duplicate then hides the Selected visit's offer box), QA-005 (consent screen lets the candidate open HR
  quick-look and other profiles), QA-006 (starting notice wording: "office computer", "draft", pool period), QA-007 (a
  published notice changes when retention changes), QA-039 ("Correct details" covers only 5 fields).
- Fix order (before the HR demo / before go-live / later) is in section 8 of the report.

## Phase 6 — QA fixes ✅ (2026-12-03, Fix log at the end of docs/QA-REVIEW-2026-12.md)

Fixes for the December 2026 QA review, in its order (before the HR demo / before go-live / quick wins). Commits:
`fix(qa-a)` 9b97394, `fix(qa-b)` 69e1ad4, `chore: stall guard` a139a13, `fix(qa-c)` 5b8f363 (local, not pushed).

| Severity | Fixed | Partly | Deferred |
|---|---|---|---|
| Major (7) | 7 | 0 | 0 |
| Minor (34) | 32 | 1 (QA-041) | 1 (QA-028) |
| Cosmetic (4) | 4 | 0 | 0 |
| Suggestion (9) | 7 | 1 (QA-053) | 1 (QA-019) |

- Group A (HR demo): consent screen isolated from the staff UI (`CandidateSurface`, import guard test); one visit per person per
  position per day with a reasoned second visit and a per-mobile advisory lock (migration 0008); the visit that describes the
  person now (`primaryFirst`); one source of truth for the day's totals (`dayTotals`); CV byte check, under-18 message,
  keyboard radio groups.
- Group B (go-live): published notices frozen (`privacy_notices.rendered`, migration 0009) with a "publish an updated notice?"
  prompt; new starting notice text (version `starting-2026-12`; the November text kept word for word); full "Correct details"
  (every intake field, logged as a correction request); typed intake kept per tab with Restore / Discard; the app's own
  confirmation dialog everywhere (`askConfirm`); contrast and accessible names (axe 22 pages: 0 serious / critical).
- Group C: manager filters and report drill-down, Lists bulk confirm / save and a setup checklist, interviewer "saved" note,
  live screens that never show the browser's error page, offers / joining rules, privacy "Withdrawal of consent" kind and
  readable access ZIP, audit viewer in words, change-password limit, lockout no longer reveals staff emails, and the rest of
  the minor / cosmetic findings.
- `scripts/stall-guard.mjs` (a `next build` hung 11 h once): 10 min without output → stop this project's processes only,
  clear the build folder, retry once; a second stall exits 3.

### Verification (Phase 6, dev PC, 2026-12-03)

- `npm run typecheck`, `npm run lint`: clean. `vitest`: 246 passed (19 files, incl. qa-fixes-a/b/c tests).
- Playwright (production build on 3197, real Chrome): 60 passed, 3 skipped (need E2E_LAN_URL / a Caddy run / a 2FA-required
  server). New `e2e/qa-fixes.spec.ts`: QA-005, 002, 001 + 003, 007, 039, 009, 037, 032 + 040.
- `npm run smoke`: 168/168. `npm run dev:check`: 24 pages. `npm run db:check`: 10 migrations, pg_trgm.
- axe-core WCAG 2.1 AA, 22 pages, 6 roles: 0 serious / critical (before: contrast on 4 screens, account-menu name everywhere).
- Headed re-tests of the reviewer's steps in the demo tenant (screenshots in the gitignored `qa/screenshots/fixes/`), and the
  changed screens at 1366×768, 1920×1080 and 1024×768: no horizontal overflow.

### Issues found while fixing (logged before fixing; re-tested)

- Esc-back on the intake never asked (the dialog closed on the same key press; the old test passed only because Playwright
  dismisses `confirm()`): fixed. Privacy request kinds showed raw codes (labels exported from a client module): fixed.
- Headless Chrome 158 drops its fake webcams for the rest of the process (logging probe, 21 passes): test environment, the e2e
  photo step falls back to the upload. A retry first added to the camera code was reverted (not the app's cause).
- Test-only: drive spec read another tenant's notice version; cleanup order for new rows; locators made unambiguous.

### Known issues / left open after Phase 6

- Needs a person: the new notice wording (QA-006) and every Hindi text (notice, token line) need legal and native-speaker
  review before real use.
- QA-028 (deferred): drive board / Joining soon 1.6–1.85 s with 10,000 candidates; profile on a 10,000-candidate tenant first.
- QA-019 (deferred): extra intake fields (employer, designation, alternate mobile, locality) need a product and legal decision.
- QA-041 (partly): settings changes are audited with keys only (no old → new values); wrong two-factor codes are not audited.
- QA-053 (partly): `/api/health` still shows version and storage driver without sign-in (install / update scripts read them).
- QA-048: message fixed; the underlying plugin limit was read in its source, not re-run (it burns recovery codes).

## QA re-review Dec 2026 (2026-12-03, report only — nothing fixed)

Independent re-check of Phase 6 in a real (headed) Chrome, fresh demo tenant plus throwaway tenants: **docs/QA-REREVIEW-2026-12.md**
(coverage: new column in `qa/coverage.csv`; screenshots in the gitignored `qa/screenshots/rereview/`).

- Verdict: **ready for the Simplen HR demo; ready for a pilot** once QA-101 is mitigated (kiosk / app mode or a hand-back lock
  on the intake PC) and the notice / Hindi texts have legal and native-speaker sign-off.
- Original 54: 49 confirmed fixed, 1 still failing (QA-048, partly improved → QA-103), 2 partly as claimed (QA-041, QA-053),
  2 deferred as claimed (QA-019, QA-028), 0 regressed.
- New: QA-101 Major (F5 + "Leave" / second tab leaves the consent screen for the HR screens), QA-102 Minor (board "Interviews
  finished" counts offers), QA-103 Minor (two-factor: valid recovery code refused after "Too many wrong codes"), QA-104 Minor
  (Joining soon has no time window: 3.7 MB at 10,000), QA-105 Minor (stale second admin window publishes over a saved draft).
- Drive day (42 walk-ins, 3 desks, 4 panels, server restart, offers, End of day / Reopen): board = day Excel = Reports.
- 10,000 candidates: drive board 0.26–0.30 s, unfiltered list ~1 s, Joining soon 0.9–1.9 s, export 2.5–4.3 s.
- Checks: tsc, lint, vitest 246, smoke 168/168, Playwright 60 passed / 3 skipped, dev:check, db:check, axe 0 on 22 pages.

## Phase 6.1 — re-review fixes ✅ (2026-12-03, Fix log at the end of docs/QA-REREVIEW-2026-12.md)

Fixes for the five findings of the QA re-review, and no test touches the `simplen` tenant any more. Commits (local, not
pushed): `test:` a4aef52 (throwaway tenants + guard), `fix(QA-103)` 2c8d252, `fix(QA-102)` 324bf8d, `fix(QA-101)` f5cc844, `fix(QA-104)` aa7637c, `fix(QA-105)` 345548f, `docs:` this entry.

- **QA-101 (Major)** consent hand-back lock: the HR session is locked while the consent screen faces the candidate
  (`sessions.candidate_screen_at`, migration 0010) and every tab of that browser knows it (`localStorage`). Reload, an open tab,
  a new tab, a typed address or the back button get only `/hand-back` ("Please hand the screen back to HR", no names) and
  APIs answer 423, until consent is done, the candidate is cancelled, or HR's own password unlocks it (audited; wrong passwords
  count towards the account lock). "Not you? Sign out" for another staff member. Kiosk / app mode: docs/INSTALL.md 9.1.
- **QA-102** board "Interviews finished" / average: only interviewer decisions count (as Reports).
- **QA-103** two-factor: when the plugin ends the sign-in, the form goes back to email / password with the reason.
- **QA-104** Joining soon: due window (30 days ahead or overdue; selected in the last 60 days without a date; both in
  Settings → Rediscovery), 50 per page, the rest counted and linked. 10,000 candidates: 94 KB, p95 ~40 ms (was 3.7 MB, 1.9 s).
- **QA-105** notice drafts carry a stamp (migration 0011); a stale window gets "changed by <name> at <time> — reload".
- Tests: `e2e/tenant.ts` throwaway tenants for the five specs that used the seed admin and for `npm run dev:check`; `signIn`
  and the smoke test refuse any tenant whose slug is not `e2e-` / `smoke-` / `demo-`.

### Verification (Phase 6.1, dev PC, 2026-12-03)

- `npx tsc --noEmit`, `npm run lint`: clean. `vitest`: 251 passed (19 files; new QA-101 cases in `session.test.ts`).
- Playwright (production build on 3197, real Chrome): 63 passed, 3 skipped (same three as before). New `e2e/fixes-6-1.spec.ts`
  (QA-101, QA-104, QA-105); QA-102 in `drive.spec.ts`, QA-103 in `security.spec.ts` with real codes.
- `npm run smoke`: 168/168. `npm run dev:check`: 24 pages. `npm run db:check`: 12 migrations, pg_trgm. `npm run package`: OK.
- `simplen` rows, count + checksum per table, before / after the final full test run: identical (0 candidates).
- Headed Chrome, the re-reviewer's steps twice each (`qa/screenshots/fixes-6-1/`, gitignored); axe 0 serious / critical on the
  changed screens; 1366 / 1920 / 1024 without sideways overflow; tester pass (HR, admin, manager, interviewer), keyboard only, two tabs, two windows.

### Issues found while fixing (logged before fixing; re-tested)

- N1 Major: lock race (an open tab cleared the flag before the server had the lock): the flag now follows the server. Fixed.
- N2 Minor: no way out of the hand-back screen for another staff member: "Not you? Sign out". Fixed.
- N3 Minor: keyboard focus lost when the two-factor step ended: the email box takes it. Fixed.
- N4 Minor: `dev:check`'s own `next dev` ran the deletion job over every tenant (2 "retention.purge" audit rows in simplen, nothing
  deleted): the job now waits during the check. Fixed; the final test run was repeated from a fresh snapshot.
- N5 Minor (deferred, pre-existing): a company with no office location gets an error page on Drive / Interview / TV.

### Parked — to resume

- [ ] Dependencies: `npm outdated`, update within the pinned majors (Next.js, Better Auth, Drizzle, Playwright), then
      `npm audit` and the full checks (tsc, lint, vitest, smoke, Playwright, dev:check, package).
- [ ] DPDP: re-check the Digital Personal Data Protection Rules' commencement dates and any notified changes before go-live
      (consent notice, retention, rights requests, breach reporting).
- [ ] Legal sign-off of the privacy notice wording and a native-speaker check of every Hindi text (notice, token line, the new
      hand-back screen).
- [ ] Real USB webcam test on the intake PC (live photo and CV pages; only fake webcams and uploads were tested), plus the
      intake browser in app / kiosk mode (INSTALL.md 9.1) with password saving off.
- [ ] AWS deploy (docs/DEPLOY-AWS.md): account, buckets, backups, alarms, go-live checklist; nothing deployed yet.
- [ ] HR demo with Simplen (FIRST-DRIVE-CHECKLIST.md), then decisions on QA-019 (extra intake fields), QA-041 (old → new values
      in the audit log), QA-053 (health details without sign-in) and the Joining soon defaults.
- [ ] Ask before clearing: `simplen` still holds leftovers of test runs from before Phase 6.1 (0 candidates; 182 sessions,
      751 audit rows incl. the 2 from N4, 5 drive days, 5 day counters, 32 export records). Untouched.

## Phase 4 — next

Manual entry by HR stays available at every step (CLAUDE.md hard rule 13; `e2e/manual-intake.spec.ts` must keep passing).
Everything below is an optional helper on top of it.

- [ ] QR one-time candidate self-fill + CV upload: HR shows a one-time QR code; the candidate fills their details and
      uploads their CV from their own phone, through a Cloudflare Tunnel (free) to the office server; link expires
      after use / a short time; HR reviews everything before saving
- [ ] Rule-based CV auto-fill as the backup when the candidate does not self-fill (offline, no paid APIs, no AI/OCR
      services: text from PDF / .docx only, patterns for name, email, mobile, experience, certifications)
- [ ] Intake reorder: Mobile → CV → Details (so self-fill / auto-fill can prefill the details)
- [ ] Field markers "from CV" / "from candidate" next to pre-filled values; every pre-filled field stays editable
- [ ] Photo flag "uploaded, not live" when the photo came from a file instead of the webcam
- Later: tenant onboarding and settings for other companies (SaaS), merge possible duplicates

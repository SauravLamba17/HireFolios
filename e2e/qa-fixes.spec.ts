import { expect, test, type Browser, type Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import postgres from "postgres";
import { confirmDialog, signIn } from "./helpers";
import { removeFiles } from "./storage";

// Phase 6 QA fixes (docs/QA-REVIEW-2026-12.md), in a throwaway tenant deleted afterwards:
// QA-005 the consent screen can't reach staff UI; QA-001 / QA-002 / QA-003 one visit per person per day;
// QA-007 the notice text is frozen at publishing.
const run = Date.now().toString(36);
const sql = postgres(process.env.DATABASE_URL!);
type Who = { id: string; email: string; password: string };
const who: Record<"hr" | "hr2" | "admin", Who> = {} as never;
let tenantId = "";

const pages: Record<string, Page> = {};
const rnd = () => `9${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  const [t] = await sql`insert into tenants (name, slug, token_prefix) values ('E2E QA Co', ${`e2e-qa-${run}`}, 'Q') returning id`;
  tenantId = t.id;
  await sql`insert into locations (tenant_id, name) values (${tenantId}, 'E2E office')`;
  await sql`insert into stages (tenant_id, name, position, is_interview, criteria) values
    (${tenantId}, 'Registered', 1, false, '[]'), (${tenantId}, 'HR screen', 2, true, '[]'), (${tenantId}, 'Offer', 3, false, '[]')`;
  await sql`insert into jobs (tenant_id, title) values (${tenantId}, 'QA Caller')`;
  await sql`insert into jobs (tenant_id, title) values (${tenantId}, 'QA Coder')`;
  for (const [key, name, role] of [["hr", "QA Desk One", "hr"], ["hr2", "QA Desk Two", "hr"], ["admin", "QA Admin", "admin"]] as const) {
    const id = crypto.randomUUID();
    const email = `${key}-${run}@e2e-qa.example.test`;
    const password = `Pw-${crypto.randomUUID().slice(0, 12)}`;
    await sql`insert into users (id, name, email, role, tenant_id) values (${id}, ${name}, ${email}, ${role}, ${tenantId})`;
    await sql`insert into accounts (id, account_id, provider_id, user_id, password) values (${crypto.randomUUID()}, ${id}, 'credential', ${id}, ${await hashPassword(password)})`;
    who[key] = { id, email, password };
    pages[key] = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
    await signIn(pages[key], who[key]);
  }
});

test.afterAll(async () => {
  for (const p of Object.values(pages)) await p.context().close();
  const t = [tenantId];
  for (const q of ["scorecards", "queue_events", "candidate_files", "consents", "dsr_requests", "other_offers"]) await sql`delete from ${sql(q)} where tenant_id in ${sql(t)}`;
  await sql`delete from applications where tenant_id in ${sql(t)}`;
  for (const q of ["panels", "drives", "candidates", "daily_counters", "audit_log", "reject_reasons", "option_items", "privacy_notices", "tenant_settings", "users", "jobs", "stages", "locations"])
    await sql`delete from ${sql(q)} where tenant_id in ${sql(t)}`;
  await sql`delete from tenants where id = ${tenantId}`;
  await removeFiles(`${tenantId}/`);
  await sql.end();
});

/** Intake up to (and optionally including) the consent screen. */
async function toConsent(p: Page, mobile: string, name: string, job = "QA Caller") {
  await p.goto("/intake");
  await p.getByRole("textbox", { name: "Mobile number" }).fill(mobile);
  await p.getByRole("button", { name: "Find" }).click();
  await p.getByRole("button", { name: /Next: details|Continue with this candidate/ }).click();
  await p.getByRole("radio", { name: job, exact: true }).click();
  await p.getByLabel("Full name").fill(name);
  await p.getByLabel("Date of birth").fill("1998-05-05");
  await p.getByLabel("City").fill("Dwarka, New Delhi");
  await p.getByLabel("Education").selectOption({ index: 1 });
  await p.getByLabel("Experience years").selectOption("1");
  await p.getByLabel("Experience months").selectOption("0");
  await p.getByLabel("Notice period").selectOption({ index: 1 });
  await p.getByLabel("How did they hear about us?").selectOption({ index: 1 });
  await p.getByRole("radiogroup", { name: "OK with night / US shift?" }).getByRole("radio", { name: "Yes" }).click();
  await p.getByRole("radiogroup", { name: "OK with voice process (calls)?" }).getByRole("radio", { name: "Yes" }).click();
  await p.getByRole("button", { name: /Next: consent/ }).click();
  await p.getByRole("button", { name: "The candidate can see the screen" }).click();
}

/** From the consent screen to the Save step (photo through the upload fallback). */
async function toSave(p: Page) {
  await p.getByRole("checkbox", { name: /I have read this notice/ }).check();
  await p.getByRole("button", { name: "I agree, continue" }).click();
  await p.getByRole("button", { name: "HR: continue to CV" }).click();
  await p.getByRole("button", { name: "Skip CV →" }).click();
  const jpeg = await p.screenshot({ type: "jpeg" });
  await p.getByTestId("camera-upload").setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await p.getByRole("button", { name: /Next: save/ }).click();
}

test("QA-005: nothing of the staff UI is reachable from the consent screen", async () => {
  const p = pages.hr;
  await toConsent(p, rnd(), `Consent Guard ${run}`);
  const dialog = p.getByRole("dialog", { name: "Privacy notice" });
  await expect(dialog).toBeVisible();
  // the staff header is inert: not clickable, not focusable
  expect(await p.locator("header").evaluate((h) => Boolean(h.closest("[inert]")))).toBe(true);
  // Tab, many times: focus never leaves the notice
  for (let i = 0; i < 25; i++) {
    await p.keyboard.press("Tab");
    expect(await p.evaluate(() => !document.activeElement || document.activeElement === document.body || Boolean(document.activeElement.closest("[role=dialog]")))).toBe(true);
  }
  // "/" (quick-look shortcut) after tapping the notice text: no search box, no list, still on the notice
  await dialog.getByRole("heading").click();
  await p.keyboard.press("/");
  await p.keyboard.type("QA");
  await p.keyboard.press("Enter");
  await expect(p.getByRole("listbox")).toHaveCount(0);
  expect(await p.evaluate(() => (document.activeElement as HTMLInputElement | null)?.placeholder ?? "")).not.toMatch(/Find a person/);
  // Esc does nothing for the candidate
  await p.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  expect(new URL(p.url()).pathname).toBe("/intake");
  // a click on where the header was hits the notice overlay, not the menu
  await p.mouse.click(400, 30);
  await expect(dialog).toBeVisible();
  // Back to HR needs HR's password (QA-101)
  await dialog.getByRole("button", { name: "Back to HR" }).click();
  await dialog.getByLabel("HR: your password").fill(who.hr.password);
  await dialog.getByRole("button", { name: "Unlock" }).click();
  await expect(p.getByRole("heading", { name: "Please turn the screen towards the candidate" })).toBeVisible();
  expect(await p.locator("header").evaluate((h) => Boolean(h.closest("[inert]")))).toBe(false);
});

test("QA-002: two desks save the same new mobile at once: one record, the other gets a clear message", async () => {
  const mobile = rnd();
  await Promise.all([toConsent(pages.hr, mobile, `Race One ${run}`), toConsent(pages.hr2, mobile, `Race Two ${run}`)]);
  await Promise.all([toSave(pages.hr), toSave(pages.hr2)]);
  await Promise.all([pages.hr.getByRole("button", { name: "Save and get token" }).click(), pages.hr2.getByRole("button", { name: "Save and get token" }).click()]);
  const saved = await Promise.all(
    [pages.hr, pages.hr2].map((p) =>
      Promise.race([
        p.getByTestId("token").waitFor().then(() => "token"),
        p.getByTestId("intake-conflict").waitFor().then(() => "conflict"),
      ]),
    ),
  );
  expect([...saved].sort()).toEqual(["conflict", "token"]);
  const loser = saved[0] === "conflict" ? pages.hr : pages.hr2;
  await expect(loser.getByTestId("intake-conflict")).toContainText(/Already registered by QA Desk (One|Two) at .* \(token Q-\d{3}\)/);
  const rows = await sql`select c.full_name, count(a.id)::int as visits from candidates c join applications a on a.candidate_id = c.id where c.tenant_id = ${tenantId} and c.mobile = ${mobile} group by c.full_name`;
  expect(rows).toHaveLength(1);
  expect(rows[0].visits).toBe(1);
  expect(rows[0].full_name).toMatch(saved[0] === "token" ? /Race One/ : /Race Two/); // the winner's name was kept
});

test("QA-001: same mobile, same position, same day is refused unless HR gives a reason", async () => {
  const p = pages.hr;
  const mobile = rnd();
  await toConsent(p, mobile, `Twice ${run}`);
  await toSave(p);
  await p.getByRole("button", { name: "Save and get token" }).click();
  await expect(p.getByTestId("token")).toBeVisible();

  await toConsent(p, mobile, `Twice ${run}`);
  await toSave(p);
  await p.getByRole("button", { name: "Save and get token" }).click();
  const box = p.getByTestId("intake-conflict");
  await expect(box).toContainText("Already registered today for this position: token Q-");
  expect((await sql`select count(*)::int as n from applications a join candidates c on c.id = a.candidate_id where c.mobile = ${mobile} and c.tenant_id = ${tenantId}`)[0].n).toBe(1);
  // a deliberate second visit, with the reason kept and audited
  await box.getByLabel(/why\?/).fill("First token was given to the wrong person by mistake");
  await box.getByRole("button", { name: "Save a second visit" }).click();
  await expect(p.getByTestId("token")).toBeVisible();
  const visits = await sql`select a.second_visit_reason from applications a join candidates c on c.id = a.candidate_id where c.mobile = ${mobile} and c.tenant_id = ${tenantId} order by a.created_at`;
  expect(visits.map((v) => v.second_visit_reason)).toEqual([null, "First token was given to the wrong person by mistake"]);
  const [audit] = await sql`select meta from audit_log where tenant_id = ${tenantId} and action = 'intake.create' order by created_at desc limit 1`;
  expect(audit.meta).toMatchObject({ secondVisit: true });
  expect(JSON.stringify(audit.meta)).not.toContain("wrong person"); // free text stays on the visit, never in the audit log

  // QA-003: the second visit marked no-show never hides the first one once it is Selected
  const [first, second] = await sql`select a.id from applications a join candidates c on c.id = a.candidate_id where c.mobile = ${mobile} and c.tenant_id = ${tenantId} order by a.created_at`;
  await sql`update applications set outcome = 'selected', decided_at = now() where id = ${first.id}`;
  await sql`update applications set outcome = 'no_show', decided_at = now() where id = ${second.id}`;
  const [{ id: candidateId }] = await sql`select id from candidates where mobile = ${mobile} and tenant_id = ${tenantId}`;
  await p.goto(`/dashboard/candidates/${candidateId}`);
  await expect(p.locator("section[aria-labelledby=name-h]")).toContainText("Selected");
  await expect(p.getByRole("button", { name: "Save offer" })).toBeVisible();
  await p.goto(`/dashboard?q=${mobile}`);
  await expect(p.locator("main")).toContainText("Selected");
});

test("QA-007: changing retention never changes the notice in use; settings ask for a new version", async () => {
  const p = pages.hr;
  const consentText = async () => {
    await toConsent(p, rnd(), `Frozen ${run}`);
    const dialog = p.getByRole("dialog", { name: "Privacy notice" });
    const en = await dialog.innerText();
    await dialog.getByRole("button", { name: "हिन्दी" }).click();
    const hi = await p.getByRole("dialog").innerText();
    // hand the screen back (QA-101: until then every staff page of this browser shows only the hand-back screen)
    await p.getByRole("button", { name: "मैं सहमत नहीं हूँ" }).click();
    await p.getByRole("button", { name: "Cancel this candidate" }).click();
    return { en, hi };
  };
  const before = await consentText();
  const [{ photo }] = await sql`select photo_retention_days as photo from tenants where id = ${tenantId}`;
  expect(before.en).toContain(`after ${photo} days`);

  // the admin shortens the photo period, as the reviewer did
  const a = pages.admin;
  await a.goto("/dashboard/settings");
  await a.getByLabel("Delete photos after (days)").fill(String(photo - 30));
  await a.getByRole("button", { name: "Save periods" }).click();
  await expect(a.getByRole("status").filter({ hasText: /^Saved\./ })).toBeVisible();
  await expect(a.getByTestId("notice-outdated")).toContainText("publish an updated privacy notice?");

  // the candidate still reads exactly the published words (byte for byte, both languages)
  const after = await consentText();
  expect(after.en).toBe(before.en);
  expect(after.hi).toBe(before.hi);
  expect(after.en).not.toContain(`after ${photo - 30} days`);
  const [n] = await sql`select rendered from privacy_notices where tenant_id = ${tenantId} and status = 'active'`;
  expect(JSON.stringify(n.rendered)).toContain(`${photo} days`);
});

test("QA-039: HR corrects every detail typed at intake; logged as a correction, field names only", async () => {
  const p = pages.hr;
  const mobile = rnd();
  await toConsent(p, mobile, `Fix Me ${run}`);
  await toSave(p);
  await p.getByRole("button", { name: "Save and get token" }).click();
  await expect(p.getByTestId("token")).toBeVisible();
  const [{ id }] = await sql`select id from candidates where mobile = ${mobile} and tenant_id = ${tenantId}`;

  await p.goto(`/dashboard/candidates/${id}`);
  await p.getByText("Correct details", { exact: true }).click();
  await p.getByLabel("Education").selectOption({ index: 2 });
  await p.getByLabel("Experience years").selectOption("3");
  await p.getByLabel("Experience months").selectOption("6");
  await p.getByLabel("Current CTC (LPA, optional)").fill("2.5");
  await p.getByLabel("Expected CTC (LPA, optional)").fill("3.2");
  await p.getByLabel("Notice period").selectOption({ index: 2 });
  await p.getByRole("group", { name: "Languages spoken" }).getByRole("button").first().click();
  await p.getByLabel("Skills (optional)").fill("Denials, AR follow-up");
  await p.getByLabel("Typing speed (WPM, optional)").fill("42");
  await p.getByRole("radiogroup", { name: "OK with night / US shift?" }).getByRole("radio", { name: "No" }).click();
  await p.getByLabel("How did they hear about us?").selectOption({ index: 2 });
  await p.getByLabel("Notes for the interview panel (optional)").fill(`Corrected note ${run}`);
  await p.getByText("More details (optional)").click();
  await p.locator("#otherCompany").fill(`Other Co ${run}`); // the profile also has the "Other offers in hand" form
  await p.locator("#otherCtcLpa").fill("3.4");
  await p.getByRole("button", { name: "Save corrections" }).click();
  await expect(p.getByRole("status").filter({ hasText: /^Saved\. The correction is logged/ })).toBeVisible();

  const [c] = await sql`select qualification, experience_months, current_ctc, expected_ctc, notice_days, languages, skills, typing_wpm, night_shift_ok from candidates where id = ${id}`;
  expect(c).toMatchObject({ experience_months: 42, current_ctc: 250000, expected_ctc: 320000, skills: "Denials, AR follow-up", typing_wpm: 42, night_shift_ok: false });
  expect(c.languages.length).toBeGreaterThan(0);
  const [a] = await sql`select source, hr_notes from applications where candidate_id = ${id}`;
  expect(a.hr_notes).toBe(`Corrected note ${run}`);
  const [o] = await sql`select company, offered_ctc from other_offers where candidate_id = ${id}`;
  expect(o).toMatchObject({ company: `Other Co ${run}`, offered_ctc: 340000 });

  const [log] = await sql`select meta from audit_log where tenant_id = ${tenantId} and action = 'candidate.correct' and entity_id = ${id}`;
  for (const f of ["education", "experienceMonths", "currentCtc", "expectedCtc", "noticeDays", "languages", "skills", "typingWpm", "nightShiftOk", "source", "hrNotes", "otherOffer"])
    expect(String(log.meta.fields).split(",")).toContain(f);
  const [dsr] = await sql`select kind, status, resolution from dsr_requests where candidate_id = ${id}`;
  expect(dsr).toMatchObject({ kind: "correction", status: "completed" });
  for (const text of [JSON.stringify(log.meta), dsr.resolution]) {
    expect(text).not.toContain("Other Co"); // names of fields, never their values
    expect(text).not.toContain("Corrected note");
    expect(text).not.toContain("Denials");
  }

  // a value the person already has stays valid after its list item is retired; only new choices must be active
  await sql`update option_items set active = false where tenant_id = ${tenantId} and list = 'education' and label = ${c.qualification}`;
  await p.reload();
  await p.getByText("Correct details", { exact: true }).click();
  await p.getByLabel("City").fill("Noida");
  await p.getByRole("button", { name: "Save corrections" }).click();
  await expect(p.getByRole("status").filter({ hasText: /^Saved\./ })).toBeVisible();
  expect((await sql`select city, qualification from candidates where id = ${id}`)[0]).toMatchObject({ city: "Noida", qualification: c.qualification });
});

test("QA-009: leaving a half-typed intake asks (app dialog); coming back offers what was typed; Discard clears it", async () => {
  const p = pages.hr2;
  const mobile = rnd();
  await p.goto("/intake");
  await p.getByRole("textbox", { name: "Mobile number" }).fill(mobile);
  await p.getByRole("button", { name: "Find" }).click();
  await p.getByRole("button", { name: /Next: details|Continue with this candidate/ }).click();
  await p.getByLabel("Full name").fill(`Kept Draft ${run}`);
  await p.getByLabel("City").fill("Rohini");

  // a header link asks first; Stay keeps everything on screen
  await p.getByRole("link", { name: "Candidates", exact: true }).click();
  await expect(p.getByTestId("confirm-dialog")).toContainText("Leave this candidate?");
  await confirmDialog(p, { cancel: true });
  await expect(p.getByLabel("Full name")).toHaveValue(`Kept Draft ${run}`);
  await p.getByRole("link", { name: "Candidates", exact: true }).click();
  await confirmDialog(p);
  await expect(p).toHaveURL(/\/dashboard/);

  // back on New candidate: the typed details are offered (never consent, CV or photo)
  await p.goto("/intake");
  const offer = p.getByTestId("intake-draft");
  await expect(offer).toContainText(`Kept Draft ${run}`);
  await offer.getByRole("button", { name: "Restore" }).click();
  await expect(p.getByLabel("Full name")).toHaveValue(`Kept Draft ${run}`);
  await expect(p.getByLabel("City")).toHaveValue("Rohini");
  const stored = await p.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith("hf-intake-draft:")).map((k) => sessionStorage.getItem(k)));
  expect(stored.join()).not.toMatch(/photo|blob:|agreed/);

  // Discard (the app dialog) clears it: nothing is offered next time
  await p.getByRole("button", { name: "Cancel" }).first().click();
  await expect(p.getByTestId("confirm-dialog")).toContainText("Discard this candidate's details?");
  await confirmDialog(p);
  await p.goto("/intake");
  await expect(p.getByRole("textbox", { name: "Mobile number" })).toBeVisible();
  await expect(p.getByTestId("intake-draft")).toHaveCount(0);
});

test("QA-037: Lists: confirm a whole list, save several changes at once; admin setup checklist", async () => {
  const a = pages.admin;
  await a.goto("/dashboard/settings/lists");
  const sources = a.locator("section", { has: a.getByRole("heading", { name: "Sources", exact: true }) });
  const samples = (await sql`select count(*)::int as n from option_items where tenant_id = ${tenantId} and list = 'source' and sample`)[0].n;
  expect(samples).toBeGreaterThan(0);
  await sources.getByRole("button", { name: /Confirm all in this list/ }).click();
  await expect(sources.getByRole("status")).toContainText(`Confirmed ${samples} item`);
  expect((await sql`select count(*)::int as n from option_items where tenant_id = ${tenantId} and list = 'source' and sample`)[0].n).toBe(0);

  const langs = a.locator("section", { has: a.getByRole("heading", { name: "Languages", exact: true }) });
  const boxes = langs.getByRole("list").getByRole("textbox", { name: "Name" });
  await boxes.nth(0).fill(`Hindi ${run}`);
  await boxes.nth(1).fill(`English ${run}`);
  await langs.getByRole("button", { name: "Save all changes (2)" }).click();
  await expect(langs.getByRole("status")).toContainText("Saved 2 changes.");
  const saved = await sql`select label from option_items where tenant_id = ${tenantId} and list = 'language' and label like ${`%${run}`}`;
  expect(saved.map((r) => r.label).sort()).toEqual([`English ${run}`, `Hindi ${run}`]);

  await a.goto("/dashboard");
  const setup = a.getByTestId("setup-checklist");
  await expect(setup).toContainText(/Setup: \d of 7 done/);
  await setup.getByText(/open the checklist/).click();
  await expect(setup.getByRole("link", { name: /privacy notice published/ })).toBeVisible();
});

test("QA-032: candidates by why-not-hired (from Reports); QA-040: a page the role can't use says so", async () => {
  const p = pages.hr;
  const mobile = rnd();
  await toConsent(p, mobile, `Costly ${run}`);
  await toSave(p);
  await p.getByRole("button", { name: "Save and get token" }).click();
  await expect(p.getByTestId("token")).toBeVisible();
  await sql`update applications set outcome = 'rejected', reject_reason = 'Salary expectation', reject_category = 'cost', decided_at = now()
    where candidate_id = (select id from candidates where mobile = ${mobile} and tenant_id = ${tenantId})`;

  await p.goto("/dashboard/reports");
  await p.getByRole("table", { name: "Why we didn't hire" }).getByRole("link").first().click();
  await expect(p).toHaveURL(/why=cost/);
  await expect(p.getByRole("link", { name: `Costly ${run}` })).toBeVisible();
  await p.goto("/dashboard?why=no_show_reason_that_does_not_exist");
  await expect(p.getByRole("link", { name: `Costly ${run}` })).toHaveCount(0);

  await p.goto("/dashboard/settings");
  await expect(p).toHaveURL(/notAllowed=1/);
  await expect(p.getByTestId("not-allowed")).toBeVisible();
});

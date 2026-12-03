import { expect, test, type Browser, type Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import postgres from "postgres";
import { signIn } from "./helpers";
import { removeFiles } from "./storage";

// Phase 6 QA fixes (docs/QA-REVIEW-2026-12.md), in a throwaway tenant deleted afterwards:
// QA-005 the consent screen can't reach staff UI; QA-001 / QA-002 / QA-003 one visit per person per day.
const run = Date.now().toString(36);
const sql = postgres(process.env.DATABASE_URL!);
type Who = { id: string; email: string; password: string };
const who: Record<"hr" | "hr2", Who> = {} as never;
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
  for (const [key, name] of [["hr", "QA Desk One"], ["hr2", "QA Desk Two"]] as const) {
    const id = crypto.randomUUID();
    const email = `${key}-${run}@e2e-qa.example.test`;
    const password = `Pw-${crypto.randomUUID().slice(0, 12)}`;
    await sql`insert into users (id, name, email, role, tenant_id) values (${id}, ${name}, ${email}, 'hr', ${tenantId})`;
    await sql`insert into accounts (id, account_id, provider_id, user_id, password) values (${crypto.randomUUID()}, ${id}, 'credential', ${id}, ${await hashPassword(password)})`;
    who[key] = { id, email, password };
    pages[key] = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
    await signIn(pages[key], who[key]);
  }
});

test.afterAll(async () => {
  for (const p of Object.values(pages)) await p.context().close();
  const t = [tenantId];
  for (const q of ["scorecards", "queue_events", "candidate_files", "consents"]) await sql`delete from ${sql(q)} where tenant_id in ${sql(t)}`;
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
  // Back to HR needs an explicit, confirmed action
  await dialog.getByRole("button", { name: "Back to HR" }).click();
  await dialog.getByRole("button", { name: "Yes, back to HR" }).click();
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

import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import postgres from "postgres";
import { confirmDialog, signIn } from "./helpers";
import { createTestTenant, type TestUser } from "./tenant";

// Phase 6.1 (docs/QA-REREVIEW-2026-12.md): QA-101 consent hand-back lock, QA-104 Joining soon window + pages,
// QA-105 stale notice draft. (QA-102: drive.spec.ts, QA-103: security.spec.ts.) One throwaway tenant, removed afterwards.
const sql = postgres(process.env.DATABASE_URL!);
const run = Date.now().toString(36);
const VIEW = { width: 1366, height: 768 };
let tenantId = "";
let who: Record<"hr" | "admin" | "admin2", TestUser>;
let remove = async () => {};
const contexts: BrowserContext[] = [];
const rnd = () => `9${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

test.beforeAll(async () => {
  const t = await createTestTenant("fix61", {
    hr: { name: "Fix Desk HR", role: "hr" },
    admin: { name: "Fix Admin Asha", role: "admin" },
    admin2: { name: "Fix Admin Bala", role: "admin" },
  });
  ({ tenantId, remove } = t);
  who = t.users;
});

test.afterAll(async () => {
  for (const c of contexts) await c.close().catch(() => {});
  await sql.end();
  await remove();
});

async function browserAs(browser: Browser, w: TestUser) {
  const c = await browser.newContext({ viewport: VIEW });
  contexts.push(c);
  const p = await c.newPage();
  await signIn(p, w);
  return { c, p };
}

async function toConsent(p: Page, mobile: string, name: string) {
  await p.goto("/intake");
  await p.getByRole("textbox", { name: "Mobile number" }).fill(mobile);
  await p.getByRole("button", { name: "Find" }).click();
  await p.getByRole("button", { name: /Next: details|Continue with this candidate/ }).click();
  await p.getByRole("radio", { name: "Medical Coder", exact: true }).click();
  await p.getByLabel("Full name").fill(name);
  await p.getByLabel("Date of birth").fill("1998-05-05");
  await p.getByLabel("City").fill("Mohali");
  await p.getByLabel("Education").selectOption({ index: 1 });
  await p.getByLabel("Experience years").selectOption("1");
  await p.getByLabel("Experience months").selectOption("0");
  await p.getByLabel("Notice period").selectOption({ index: 1 });
  await p.getByLabel("How did they hear about us?").selectOption({ index: 1 });
  await p.getByRole("radiogroup", { name: "OK with night / US shift?" }).getByRole("radio", { name: "Yes" }).click();
  await p.getByRole("radiogroup", { name: "OK with voice process (calls)?" }).getByRole("radio", { name: "Yes" }).click();
  await p.getByRole("button", { name: /Next: consent/ }).click();
  await p.getByRole("button", { name: "The candidate can see the screen" }).click();
  await expect(p.getByRole("dialog", { name: "Privacy notice" })).toBeVisible();
}

const screenFlag = async () => (await sql`select count(*)::int as n from sessions where user_id = ${who.hr.id} and candidate_screen_at is not null`)[0].n;

/** Only the candidate-safe hand-back screen: no header, quick-look, names or draft restore. */
async function expectHandBack(p: Page, candidateName: string) {
  await expect(p).toHaveURL(/\/hand-back$/);
  await expect(p.getByRole("heading", { name: "Please hand the screen back to HR." })).toBeVisible();
  await expect(p.locator("header")).toHaveCount(0);
  await expect(p.getByPlaceholder(/Find a person/)).toHaveCount(0);
  await expect(p.getByTestId("intake-draft")).toHaveCount(0);
  const text = await p.locator("body").innerText();
  expect(text).not.toContain(candidateName);
  expect(text).not.toContain(who.hr.name);
}

test("QA-101: the consent screen locks every tab of this browser (reload, open tab, new tab, typed address, back) until HR's password", async ({ browser }) => {
  const { c, p: other } = await browserAs(browser, who.hr);
  await other.goto("/dashboard"); // a staff tab already open in the same browser
  const p = await c.newPage();
  const name = `Lock Person ${run}`;
  const mobile = rnd();
  await toConsent(p, mobile, name);
  await expect.poll(screenFlag).toBe(1); // the server flag on this sign-in

  // the tab that was already open goes to the hand-back screen by itself
  await expectHandBack(other, name);

  // F5 and "Leave" on the consent screen
  p.once("dialog", (d) => void d.accept());
  await p.reload();
  await expectHandBack(p, name);

  // a second tab, typed addresses, the back button
  const p2 = await c.newPage();
  for (const url of ["/intake", "/dashboard", `/dashboard?q=${encodeURIComponent(name)}`, "/", "/account/password", "/dashboard/settings", "/login"]) {
    await p2.goto(url);
    await expectHandBack(p2, name);
  }
  await p2.goBack();
  await expectHandBack(p2, name);
  await p.goBack();
  await expectHandBack(p, name);

  // every API refuses while the screen is with the candidate (only the unlock works)
  for (const url of [`/api/candidates/lookup?mobile=${mobile}`, "/api/quicklook?q=Lock", "/api/auth/get-session"]) expect((await p2.request.get(url)).status(), url).toBe(423);

  // a wrong password stays locked (and is counted); HR's password unlocks
  await p2.getByLabel("HR: your password").fill("not-the-password");
  await p2.getByRole("button", { name: "Unlock" }).click();
  await expect(p2.getByRole("alert").filter({ hasText: /\S/ })).toContainText("That password is not right.");
  expect(await screenFlag()).toBe(1);
  await p2.getByLabel("HR: your password").fill(who.hr.password);
  await p2.getByRole("button", { name: "Unlock" }).click();
  await expect(p2).toHaveURL(/\/intake$/);
  expect(await screenFlag()).toBe(0);
  await expect(p2.getByTestId("intake-draft")).toHaveCount(0); // the draft belongs to the reloaded tab only (sessionStorage)
  await p.reload();
  await expect(p).toHaveURL(/\/intake$/);
  await expect(p.getByTestId("intake-draft")).toContainText(name); // HR gets the typed details back

  // consent given → "HR: continue to CV" hands the screen back; so does "Cancel this candidate"
  await toConsent(p, rnd(), `Lock Agree ${run}`);
  await expect.poll(screenFlag).toBe(1);
  await p.getByRole("checkbox", { name: /I have read this notice/ }).check();
  await p.getByRole("button", { name: "I agree, continue" }).click();
  await p.getByRole("button", { name: "HR: continue to CV" }).click();
  await expect.poll(screenFlag).toBe(0);
  expect(await p.evaluate(() => localStorage.getItem("hf-candidate-screen"))).toBeNull();
  await p.getByRole("button", { name: "Cancel" }).first().click();
  await confirmDialog(p);
  await toConsent(p, rnd(), `Lock Cancel ${run}`);
  await expect.poll(screenFlag).toBe(1);
  await p.getByRole("button", { name: "I do not agree" }).click();
  await p.getByRole("button", { name: "Cancel this candidate" }).click();
  await expect.poll(screenFlag).toBe(0);

  // someone else takes over the PC (or HR forgot the password): "Not you? Sign out" ends this sign-in, shows nothing
  await toConsent(p, rnd(), `Lock Away ${run}`);
  await expect.poll(screenFlag).toBe(1);
  const p3 = await c.newPage();
  await p3.goto("/dashboard");
  await expectHandBack(p3, `Lock Away ${run}`);
  await p3.getByRole("button", { name: "Not you? Sign out" }).click();
  await expect(p3).toHaveURL(/\/login$/);
  expect(await screenFlag()).toBe(0); // that sign-in is gone
  await p3.goto("/dashboard");
  await expect(p3).toHaveURL(/\/login$/);

  // audited with ids only
  const audit = await sql`select action, meta from audit_log where tenant_id = ${tenantId} and action like 'candidate_screen.%' order by id`;
  const actions = audit.map((a) => a.action);
  for (const a of ["candidate_screen.lock", "candidate_screen.unlock_failed", "candidate_screen.unlock", "candidate_screen.release", "candidate_screen.sign_out"]) expect(actions).toContain(a);
  expect(JSON.stringify(audit)).not.toMatch(/Lock (Person|Agree|Cancel|Away)|Fix Desk/);
  await sql`update users set failed_sign_ins = 0 where id = ${who.hr.id}`;
});

test("QA-104: Joining soon lists only who is due (window from Settings), 50 per page, and counts the rest", async ({ browser }) => {
  const [job] = await sql`select id from jobs where tenant_id = ${tenantId} limit 1`;
  const [loc] = await sql`select id from locations where tenant_id = ${tenantId} limit 1`;
  const [offer] = await sql`select id from stages where tenant_id = ${tenantId} and name = 'Offer'`;
  const ist = (days: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + days * 864e5));
  const add = async (n: number, name: string, joining: string | null, decidedDaysAgo: number) => {
    const [c] = await sql`insert into candidates (tenant_id, full_name, mobile, date_of_birth, city, qualification, experience_months, search_text)
      values (${tenantId}, ${name}, ${`7${String(Date.now()).slice(-6)}${String(n).padStart(3, "0")}`}, '1996-05-05', 'Mohali', 'B.Com', 12, ${name}) returning id`;
    await sql`insert into applications (tenant_id, candidate_id, job_id, location_id, token, token_date, current_stage_id, outcome, client_request_id, decided_at, joining_date)
      values (${tenantId}, ${c.id}, ${job.id}, ${loc.id}, ${`J-${n}`}, ${ist(-decidedDaysAgo)}, ${offer.id}, 'selected', ${crypto.randomUUID()}, ${new Date(Date.now() - decidedDaysAgo * 864e5)}, ${joining})`;
  };
  await add(1, `Due Soon ${run}`, ist(10), 3);
  await add(2, `Due Overdue ${run}`, ist(-5), 40);
  await add(3, `Due Undated ${run}`, null, 10);
  await add(4, `Later Joiner ${run}`, ist(45), 5);
  await add(5, `Old Undated ${run}`, null, 90);
  const { p } = await browserAs(browser, who.admin);
  await p.goto("/dashboard/joining");
  const list = p.getByRole("list", { name: "Joining soon" });
  await expect(list.getByRole("listitem").filter({ has: p.getByRole("link") })).toHaveCount(3);
  for (const n of ["Due Soon", "Due Overdue", "Due Undated"]) await expect(list).toContainText(`${n} ${run}`);
  await expect(p.getByTestId("joining-scope")).toContainText("3 due · 2 more selected visits are outside this window");
  await expect(p.getByRole("link", { name: "candidate list, status Selected" })).toHaveAttribute("href", "/dashboard?status=selected");

  // the window is a setting
  await sql`insert into tenant_settings (tenant_id, key, value) values (${tenantId}, 'joining_window_days', '60'), (${tenantId}, 'joining_undated_days', '120')
    on conflict (tenant_id, key) do update set value = excluded.value`;
  await p.reload();
  await expect(p.getByTestId("joining-scope")).toContainText("5 due");
  await p.goto("/dashboard/settings/rediscovery");
  await expect(p.getByRole("heading", { name: "Joining soon list" })).toBeVisible();
  await expect(p.getByLabel("Joining within (days)")).toHaveValue("60");

  // 50 per page
  for (let i = 0; i < 50; i++) await add(100 + i, `Page Person ${String(i).padStart(2, "0")} ${run}`, ist(20), 2);
  await p.goto("/dashboard/joining");
  await expect(list.getByRole("listitem").filter({ has: p.getByRole("link") })).toHaveCount(50);
  const pages = p.getByRole("navigation", { name: "Pages" });
  await expect(pages).toContainText("1–50 of 55");
  await pages.getByRole("link", { name: "Next →" }).click();
  await expect(p).toHaveURL(/page=2$/);
  await expect(list.getByRole("listitem").filter({ has: p.getByRole("link") })).toHaveCount(5);
  await expect(pages).toContainText("51–55 of 55");
});

test("QA-105: a stale notice editor window can't save, publish or discard over another admin's draft", async ({ browser }) => {
  const { p: a } = await browserAs(browser, who.admin);
  const { p: b } = await browserAs(browser, who.admin2);
  await a.goto("/intake"); // a new company's notice is created when intake first opens
  await a.goto("/dashboard/settings/notice");
  await a.getByRole("button", { name: "Start a new version" }).click();
  await expect(a.getByRole("heading", { name: "Draft (not shown to candidates yet)" })).toBeVisible();
  await b.goto("/dashboard/settings/notice"); // window B loads the same draft
  await expect(b.getByRole("heading", { name: "Draft (not shown to candidates yet)" })).toBeVisible();

  for (const p of [a, b]) {
    await p.getByLabel("Name", { exact: true }).fill(p === a ? "Asha Contact" : "Bala Contact");
    await p.getByLabel("Email", { exact: true }).fill(`dpo-${run}@e2e.example.test`);
  }
  const p1a = a.getByLabel("Paragraph 1");
  await p1a.fill(`${await p1a.inputValue()} (A ${run})`);
  await a.getByRole("button", { name: "Save draft" }).click();
  await expect(a.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  await a.getByRole("button", { name: "Save draft" }).click(); // A's own second save is not "stale"
  await expect(a.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();

  // B still has the old draft: publish, save and discard are refused with who and when
  const p1b = b.getByLabel("Paragraph 1");
  await p1b.fill(`${await p1b.inputValue()} (B ${run})`);
  await b.getByRole("button", { name: "Publish as new version" }).click();
  await confirmDialog(b);
  const stale = b.getByRole("alert").filter({ hasText: "This draft was changed by Fix Admin Asha at" });
  await expect(stale).toContainText("reload the page");
  await b.getByRole("button", { name: "Save draft" }).click();
  await expect(stale).toBeVisible();
  await b.getByRole("button", { name: "Discard draft" }).click();
  await confirmDialog(b);
  await expect(stale).toBeVisible();
  const [d] = await sql`select status, texts, contact_name, updated_by from privacy_notices where tenant_id = ${tenantId} and status = 'draft'`;
  expect(JSON.stringify(d.texts)).toContain(`(A ${run})`);
  expect(JSON.stringify(d.texts)).not.toContain(`(B ${run})`);
  expect(d.contact_name).toBe("Asha Contact");
  expect(d.updated_by).toBe(who.admin.id);

  // after a reload B sees A's text and can carry on; then A's old window is the stale one
  await b.reload();
  await expect(b.getByLabel("Paragraph 1")).toHaveValue(new RegExp(`\\(A ${run}\\)$`));
  await b.getByRole("button", { name: "Publish as new version" }).click();
  await confirmDialog(b);
  await expect(b.getByRole("button", { name: "Start a new version" })).toBeVisible();
  await a.getByRole("button", { name: "Save draft" }).click();
  await expect(a.getByRole("alert").filter({ hasText: "This draft was published by Fix Admin Bala at" })).toContainText("reload the page");
  const [active] = await sql`select texts, published_by from privacy_notices where tenant_id = ${tenantId} and status = 'active'`;
  expect(active.published_by).toBe(who.admin2.id);
  expect(JSON.stringify(active.texts)).toContain(`(A ${run})`);
});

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


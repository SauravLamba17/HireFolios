import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";
import { createTestTenant, type TestUser } from "./tenant";

// Supported browsers (Chrome, Edge) at the office screen sizes: key pages load, nothing scrolls sideways, and the
// "please use Chrome or Edge" notice stays hidden. Run with PW_CHANNEL=chrome and PW_CHANNEL=msedge.
let admin: TestUser;
let remove = async () => {};
test.beforeAll(async () => {
  const t = await createTestTenant("browsers", { admin: { name: "E2E Browsers Admin", role: "admin" } });
  admin = t.users.admin;
  remove = t.remove;
});
test.afterAll(() => remove());
const PAGES = ["/dashboard", "/intake", "/dashboard/drive", "/dashboard/reports", "/dashboard/settings", "/dashboard/settings/lists", "/dashboard/settings/notice", "/dashboard/settings/company", "/tv",
  // Phase 3.6 rediscovery
  "/dashboard/pool", "/dashboard/bulk?needed=5&budget=4", "/dashboard/pushes", "/dashboard/suggestions", "/dashboard/callbacks", "/dashboard/joining", "/dashboard/settings/rediscovery"];

for (const size of [{ width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
  test(`key pages at ${size.width}x${size.height} in ${process.env.PW_CHANNEL || "chromium"}`, async ({ browser }) => {
    const page = await (await browser.newContext({ viewport: size })).newPage();
    await page.goto("/login");
    const version = await page.evaluate(() => navigator.userAgent.match(/(?:Edg|Chrome)\/[\d.]+/g)?.join(" "));
    test.info().annotations.push({ type: "browser", description: version ?? "?" });
    await expect(page.getByRole("note")).toHaveCount(0);
    await signIn(page, admin);
    for (const p of PAGES) {
      const res = await page.goto(p);
      expect(res?.status(), p).toBeLessThan(400);
      await expect(page.locator("main, h1").first()).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${p} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(0);
      await expect(page.getByRole("note"), `${p} shows the browser notice`).toHaveCount(0);
    }
    await page.context().close();
  });
}

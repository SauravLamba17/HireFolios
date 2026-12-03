// npm run dev:check — starts `next dev` (its own dist folder and port, so a running preview is untouched),
// signs in as the admin of a throwaway tenant (e2e-devcheck-…, deleted afterwards: never a real company's tenant),
// loads the key pages and fails on any 5xx or dev build error. Catches dev-only breaks (e.g. node:* modules pulled into the edge compile)
// that a production build does not show. Needs the database up. DEV_CHECK_PORT (default 3199).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { hashPassword } from "better-auth/crypto";
import postgres from "postgres";

try { process.loadEnvFile(); } catch { /* no .env: use the real environment */ }
const port = process.env.DEV_CHECK_PORT || "3199";
const base = `http://127.0.0.1:${port}`;
const PAGES = [
  "/login", "/intake", "/dashboard", "/dashboard/drive", "/dashboard/reports", "/dashboard/privacy",
  "/dashboard/audit", "/dashboard/settings", "/dashboard/settings/lists", "/dashboard/settings/notice", "/dashboard/settings/company", "/dashboard/users", "/interview", "/tv", "/account/password", "/api/health",
  // Phase 3.6 rediscovery
  "/dashboard/pool", "/dashboard/bulk?needed=5&budget=4", "/dashboard/pushes", "/dashboard/suggestions", "/dashboard/callbacks", "/dashboard/joining", "/dashboard/settings/rediscovery", "/api/quicklook?q=sample",
];
const BAD = /Module build failed|UnhandledSchemeError|Failed to compile|⨯|Error: /;

// Throwaway tenant + admin for the signed-in pages (removed in finally).
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
const run = Date.now().toString(36);
const slug = `e2e-devcheck-${run}`;
const admin = { id: crypto.randomUUID(), email: `admin-${run}@${slug}.example.test`, password: `Pw-${crypto.randomUUID().slice(0, 12)}` };
const [{ id: tenantId }] = await sql`insert into tenants (name, slug, token_prefix) values ('E2E dev check', ${slug}, 'E') returning id`;
await sql`insert into locations (tenant_id, name) values (${tenantId}, 'Dev check office')`; // the drive board needs one
await sql`insert into stages (tenant_id, name, position, is_interview, criteria) values (${tenantId}, 'Registered', 1, false, '[]'), (${tenantId}, 'HR screen', 2, true, '[]')`;
await sql`insert into jobs (tenant_id, title) values (${tenantId}, 'Dev check job')`;
await sql`insert into users (id, name, email, role, tenant_id) values (${admin.id}, 'Dev check admin', ${admin.email}, 'admin', ${tenantId})`;
await sql`insert into accounts (id, account_id, provider_id, user_id, password) values (${crypto.randomUUID()}, ${admin.id}, 'credential', ${admin.id}, ${await hashPassword(admin.password)})`;
async function removeTenant() {
  let left = (await sql`select c.table_name as t from information_schema.columns c join information_schema.tables x
    on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'tenant_id' and c.table_name <> 'tenants'`).map((r) => r.t);
  for (let pass = 0; left.length && pass < 12; pass++) {
    const blocked = [];
    for (const t of left) await sql`delete from ${sql(t)} where tenant_id = ${tenantId}`.catch((e) => { if (e.code !== "23503") throw e; blocked.push(t); });
    left = blocked;
  }
  await sql`delete from tenants where id = ${tenantId} and slug = ${slug}`;
  await sql.end();
}

// next dev adds its dist folder's types to tsconfig.json: put the file back afterwards.
const tsconfig = fs.readFileSync("tsconfig.json", "utf8");
let log = "";
const dev = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", port, "-H", "127.0.0.1"], {
  // the deletion job is scheduled (checked below) but waits all day ("office hours"): a check never deletes or audits anything
  // in a real tenant (it would run 15 s after start-up otherwise; 23:59-00:00 India time is the one minute it could)
  env: { ...process.env, NEXT_DIST_DIR: ".next-devcheck", OFFICE_HOURS: "00:00-23:59" },
});
dev.stdout.on("data", (d) => (log += d));
dev.stderr.on("data", (d) => (log += d));

const problems = [];
try {
  for (let i = 0; !log.includes("Ready in"); i++) {
    if (i > 120 || dev.exitCode !== null) throw new Error("next dev did not start:\n" + log);
    await new Promise((r) => setTimeout(r, 500));
  }
  const res = await fetch(`${base}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ email: admin.email, password: admin.password }),
  });
  if (!res.ok) problems.push(`sign-in as the test admin: ${res.status}`);
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  for (const p of PAGES) {
    const res = await fetch(base + p, { headers: { cookie }, redirect: "manual" });
    const body = await res.text();
    const ok = res.status < 500 && !body.includes("UnhandledSchemeError") && !body.includes("Module build failed");
    console.log(`${ok ? "ok  " : "FAIL"} ${res.status} ${p}`);
    if (!ok) problems.push(`${p}: ${res.status}`);
  }
  const bad = log.split("\n").filter((l) => BAD.test(l));
  if (bad.length) problems.push("dev server output:\n  " + bad.join("\n  "));
  if (process.env.PURGE_JOB !== "off") {
    const n = log.split("retention.scheduled").length - 1; // the deletion job's start-up log line (src/lib/purge.ts)
    if (n !== 1) problems.push(`deletion job scheduled ${n} times (expected once)`);
  }
} catch (e) {
  problems.push(String(e));
} finally {
  // next dev runs the server in a child process: end the whole tree (Windows leaves children behind otherwise).
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(dev.pid), "/T", "/F"]);
  else dev.kill();
  fs.writeFileSync("tsconfig.json", tsconfig);
  await removeTenant().catch((e) => problems.push(`removing the test tenant: ${e}`));
}
if (problems.length) {
  console.error("\nnext dev check FAILED:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`\nnext dev check passed: ${PAGES.length} pages, no build errors`);
process.exit(0);

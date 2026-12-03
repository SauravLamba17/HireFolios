import { hashPassword } from "better-auth/crypto";
import postgres from "postgres";
import { removeFiles } from "./storage";

// Tests never sign in to, change or delete a real company's tenant (e.g. simplen). Everything runs in throwaway
// tenants whose slug starts with one of these; the helpers below fail loudly for any other tenant.
export const TEST_SLUG = /^(e2e|smoke|demo)-/;
const sql = postgres(process.env.DATABASE_URL!, { max: 2, idle_timeout: 5, onnotice: () => {} });

function refuse(slug: string): never {
  throw new Error(`Refusing to use tenant "${slug}": tests run only in tenants whose slug starts with e2e-, smoke- or demo-.`);
}

/** Before every sign-in (helpers.signIn): the account must belong to a test tenant. Unknown emails pass (wrong-email tests). */
export async function assertTestAccount(email: string) {
  const [r] = await sql<{ slug: string }[]>`select t.slug from users u join tenants t on t.id = u.tenant_id where u.email = ${email.trim().toLowerCase()}`;
  if (r && !TEST_SLUG.test(r.slug)) refuse(r.slug);
}

type Role = "admin" | "hr" | "interviewer" | "manager" | "display";
export type TestUser = { id: string; name: string; email: string; password: string };

/**
 * A throwaway tenant (slug `e2e-<key>-<run>`) with a location, three stages, the given jobs and users with permanent
 * passwords. Lists and the privacy notice start from the defaults, as for a new company. `remove()` deletes all of it.
 */
export async function createTestTenant<K extends string>(key: string, users: Record<K, { name: string; role: Role }>, jobs = ["Medical Coder", "AR Caller / AR Analyst"]) {
  const run = Date.now().toString(36);
  const slug = `e2e-${key}-${run}`;
  if (!TEST_SLUG.test(slug)) refuse(slug);
  const [t] = await sql<{ id: string }[]>`insert into tenants (name, slug, token_prefix) values (${`E2E ${key} Co`}, ${slug}, 'A') returning id`;
  const tenantId = t.id;
  await sql`insert into locations (tenant_id, name) values (${tenantId}, 'E2E office')`;
  await sql`insert into stages (tenant_id, name, position, is_interview, criteria) values
    (${tenantId}, 'Registered', 1, false, '[]'), (${tenantId}, 'HR screen', 2, true, '[]'), (${tenantId}, 'Offer', 3, false, '[]')`;
  for (const title of jobs) await sql`insert into jobs (tenant_id, title) values (${tenantId}, ${title})`;
  const who = {} as Record<K, TestUser>;
  for (const [k, u] of Object.entries(users) as [K, { name: string; role: Role }][]) {
    const id = crypto.randomUUID();
    const email = `${k}-${run}@${slug}.example.test`;
    const password = `Pw-${crypto.randomUUID().slice(0, 12)}`;
    await sql`insert into users (id, name, email, role, tenant_id) values (${id}, ${u.name}, ${email}, ${u.role}, ${tenantId})`;
    await sql`insert into accounts (id, account_id, provider_id, user_id, password) values (${crypto.randomUUID()}, ${id}, 'credential', ${id}, ${await hashPassword(password)})`;
    who[k] = { id, name: u.name, email, password };
  }
  return { tenantId, slug, users: who, remove: () => removeTestTenant(tenantId) };
}

/** Deletes a test tenant with every row that has its tenant_id (in dependency order) and its stored files. */
export async function removeTestTenant(tenantId: string) {
  if (!tenantId) return;
  const [t] = await sql<{ slug: string }[]>`select slug from tenants where id = ${tenantId}`;
  if (!t) return;
  if (!TEST_SLUG.test(t.slug)) refuse(t.slug);
  let left = (
    await sql<{ name: string }[]>`select c.table_name as name from information_schema.columns c
      join information_schema.tables x on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
      where c.table_schema = 'public' and c.column_name = 'tenant_id' and c.table_name <> 'tenants'`
  ).map((r) => r.name);
  for (let pass = 0; left.length && pass < 12; pass++) {
    const blocked: string[] = [];
    for (const table of left) {
      try {
        await sql`delete from ${sql(table)} where tenant_id = ${tenantId}`;
      } catch (e) {
        if ((e as { code?: string }).code !== "23503") throw e; // still referenced: try again after the others
        blocked.push(table);
      }
    }
    left = blocked;
  }
  if (left.length) throw new Error(`Could not delete test tenant ${t.slug}: ${left.join(", ")} still referenced`);
  await sql`delete from tenants where id = ${tenantId}`;
  await removeFiles(`${tenantId}/`);
}

// Admin: first-time setup checklist on the Candidates page (QA-037). Every line is worked out from the tenant's own rows;
// the card disappears once everything is done. Server component.
import Link from "next/link";
import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { jobs, optionItems, privacyNotices, stages, tenants, users } from "@/db/schema";
import { getSettingsWithSample } from "@/lib/rediscovery/settings-db";

export async function SetupChecklist({ tenantId }: { tenantId: string }) {
  const [[t], [lists], [notice], [open], interviewRounds, staffRoles, settings] = await Promise.all([
    db.select({ sample: tenants.profileSample }).from(tenants).where(eq(tenants.id, tenantId)),
    db.select({ n: count() }).from(optionItems).where(and(eq(optionItems.tenantId, tenantId), eq(optionItems.sample, true))),
    db.select({ sample: privacyNotices.sample }).from(privacyNotices).where(and(eq(privacyNotices.tenantId, tenantId), eq(privacyNotices.status, "active"))),
    db.select({ n: count() }).from(jobs).where(and(eq(jobs.tenantId, tenantId), eq(jobs.status, "open"))),
    db.select({ name: stages.name, criteria: stages.criteria }).from(stages).where(and(eq(stages.tenantId, tenantId), eq(stages.isInterview, true))),
    db
      .select({ role: users.role, n: count() })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.active, true)))
      .groupBy(users.role),
    getSettingsWithSample(tenantId),
  ]);
  const has = (role: string) => staffRoles.some((r) => r.role === role && r.n > 0);
  const unscored = interviewRounds.filter((s) => !s.criteria.some((c) => c.required)).map((s) => s.name);
  const steps: { done: boolean; text: string; href: string }[] = [
    { done: !t?.sample, text: "Company name, short name, token prefix and logo saved", href: "/dashboard/settings/company" },
    { done: open.n > 0, text: "At least one open position", href: "/dashboard/settings" },
    {
      done: interviewRounds.length > 0 && unscored.length === 0,
      text: unscored.length ? `Interview rounds with no required score: ${unscored.join(", ")} (suggestions need scores)` : "Every interview round has a required score",
      href: "/dashboard/settings",
    },
    { done: lists.n === 0, text: lists.n ? `Lists checked (${lists.n} sample items left)` : "Lists checked", href: "/dashboard/settings/lists" },
    { done: notice ? !notice.sample : false, text: "Your own privacy notice published (checked by legal, contact person named)", href: "/dashboard/settings/notice" },
    { done: has("hr") && has("interviewer"), text: "Staff accounts: at least one HR and one interviewer", href: "/dashboard/users" },
    { done: Object.values(settings.sample).every((s) => !s), text: "Rediscovery settings reviewed (scores, keep period, cooling)", href: "/dashboard/settings/rediscovery" },
  ];
  const left = steps.filter((s) => !s.done).length;
  if (left === 0) return null;
  return (
    // one line until opened (QA-050: the candidate list stays above the fold)
    <details className="card py-3" data-testid="setup-checklist">
      <summary className="cursor-pointer text-base font-semibold">
        Setup: {steps.length - left} of {steps.length} done <span className="font-normal text-blue-800 underline">open the checklist</span>
      </summary>
      <ul className="mt-3 space-y-1">
        {steps.map((s) => (
          <li key={s.text} className="flex items-start gap-2">
            <span aria-hidden="true" className={s.done ? "text-green-700" : "text-amber-700"}>{s.done ? "✓" : "○"}</span>
            {s.done ? (
              <span className="text-slate-600">{s.text}</span>
            ) : (
              <Link href={s.href} className="text-blue-800 underline">{s.text}</Link>
            )}
            <span className="sr-only">{s.done ? "(done)" : "(to do)"}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}


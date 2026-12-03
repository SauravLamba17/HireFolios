import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { applications, candidates, jobs } from "@/db/schema";
import { RediscoveryTabs } from "@/components/rediscovery-tabs";
import { formatDayIST, todayIST } from "@/lib/ist";
import { formatLpa } from "@/lib/money";
import { OFFER_STATUS_LABELS } from "@/lib/options";
import { risksFor } from "@/lib/rediscovery/data";
import { getSettings } from "@/lib/rediscovery/settings-db";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Joining soon" };

const PAGE_SIZE = 50;

// Selected / offered people who have not joined yet, with joining-risk hints (HR, manager, admin). Hints never change an outcome.
// QA-104: only who is due (Settings → Rediscovery → Joining soon list), 50 per page; the rest are counted and linked.
export default async function JoiningPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const staff = await requireStaff("rediscovery");
  const set = await getSettings(staff.tenantId);
  const windowDays = set.joining_window_days;
  const undatedDays = set.joining_undated_days;
  const selected = and(eq(applications.tenantId, staff.tenantId), eq(applications.outcome, "selected"));
  const due = sql`(${applications.joiningDate} <= ${todayIST()}::date + ${windowDays}::int
    or (${applications.joiningDate} is null and coalesce(${applications.decidedAt}, ${applications.createdAt}) >= now() - make_interval(days => ${undatedDays}::int)))`;
  const [{ shown, all }] = await db.select({ shown: sql<number>`count(*) filter (where ${due})::int`, all: sql<number>`count(*)::int` }).from(applications).where(selected);
  const pages = Math.max(1, Math.ceil(shown / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number.parseInt((await searchParams).page ?? "1", 10) || 1), pages);
  const rows = await db
    .select({ id: applications.id, candidateId: candidates.id, name: candidates.fullName, mobile: candidates.mobile, job: jobs.title, offerStatus: applications.offerStatus, offeredCtc: applications.offeredCtc, joiningDate: applications.joiningDate })
    .from(applications)
    .innerJoin(candidates, eq(candidates.id, applications.candidateId))
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .where(and(selected, due))
    .orderBy(sql`${applications.joiningDate} asc nulls last`, asc(candidates.fullName), asc(applications.id))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);
  const risks = await risksFor(staff.tenantId, rows.map((r) => r.id));
  const first = (page - 1) * PAGE_SIZE + 1;
  return (
    <div className="space-y-6">
      <RediscoveryTabs />
      <div>
        <h1 className="text-2xl font-semibold">Joining soon</h1>
        <p className="mt-1 max-w-3xl text-slate-600">
          Selected and offered people who have not joined yet and are due: joining in the next {windowDays} days or already past the date, or selected in the
          last {undatedDays} days without a date. Earliest joining date first. Hints are only reasons to call and check; they never change a result. The
          window and each hint are in Settings → Rediscovery.
        </p>
        <p className="mt-1 max-w-3xl text-sm text-slate-600" data-testid="joining-scope">
          {shown} due{all > shown ? (
            <>
              {" "}· {all - shown} more selected {all - shown === 1 ? "visit is" : "visits are"} outside this window:{" "}
              <Link href="/dashboard?status=selected" className="text-blue-800 underline">candidate list, status Selected</Link>
            </>
          ) : null}
          . Reports count everyone selected in their date range, including people who have joined or declined.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="card text-slate-600">Nobody is due to join in this window.</p>
      ) : (
        <ul className="space-y-3" aria-label="Joining soon">
          {rows.map((r) => {
            const h = risks.get(r.id) ?? [];
            return (
              <li key={r.id} className="card space-y-1 p-4" aria-label={`Joining: ${r.name}`}>
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <Link href={`/dashboard/candidates/${r.candidateId}`} className="text-lg font-semibold text-blue-800 underline">{r.name}</Link>
                  <span className="text-slate-600">{r.mobile} · {r.job}</span>
                </p>
                <p className="text-sm text-slate-700">
                  {r.offerStatus ? OFFER_STATUS_LABELS[r.offerStatus] : "Selected, no offer recorded"}
                  {r.offeredCtc !== null && ` ${formatLpa(r.offeredCtc)}`}
                  {r.joiningDate ? ` · joining ${formatDayIST(r.joiningDate)}` : " · no joining date"}
                </p>
                {h.length ? (
                  <ul className="list-disc pl-5 text-sm text-amber-900" data-testid="risk-hints">
                    {h.map((x) => <li key={x.code}>{x.text}</li>)}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-600" data-testid="risk-hints">No risk hints</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {shown > PAGE_SIZE && (
        <nav className="flex items-center justify-between gap-4" aria-label="Pages">
          {page > 1 ? <Link href={`/dashboard/joining?page=${page - 1}`} className="btn btn-secondary">← Previous</Link> : <span />}
          <span className="text-slate-600">
            {first}–{first + rows.length - 1} of {shown}
          </span>
          {page < pages ? <Link href={`/dashboard/joining?page=${page + 1}`} className="btn btn-secondary">Next →</Link> : <span />}
        </nav>
      )}
    </div>
  );
}

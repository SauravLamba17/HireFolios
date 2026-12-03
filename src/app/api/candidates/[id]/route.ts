import { and, eq } from "drizzle-orm";
import { db, isUuid } from "@/db";
import { applications, candidates } from "@/db/schema";
import { act, badRequest } from "@/lib/api";
import { firstIssue, makeCorrection } from "@/lib/intake";
import { withValues } from "@/lib/lists";
import { getOptionLists } from "@/lib/lists-db";
import { correctCandidate } from "@/lib/privacy";
import { requireStaffApi } from "@/lib/session";

// Corrections (admin, HR; QA-039): fix any detail of a candidate, with the same rules as intake (18+, real date, valid
// email, Indian mobile, list values). Values the record already has stay valid even if their list item was retired.
// Audited, and logged as a correction in the rights-request log, with field names only.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { staff, error } = await requireStaffApi(req, "privacy");
  if (error) return error;
  const { id } = await params;
  if (!isUuid(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const [c] = await db.select().from(candidates).where(and(eq(candidates.id, id), eq(candidates.tenantId, staff.tenantId)));
  if (!c) return Response.json({ error: "Not found" }, { status: 404 });
  const sources = await db
    .select({ source: applications.source })
    .from(applications)
    .where(and(eq(applications.tenantId, staff.tenantId), eq(applications.candidateId, id)));
  const lists = withValues(await getOptionLists(staff.tenantId), {
    education: [c.qualification],
    language: c.languages,
    certification: c.certifications,
    coding_specialty: c.codingSpecialties,
    ehr_software: c.ehrSoftware,
    source: sources.map((s) => s.source),
    notice_period: [c.noticeDays],
  });
  const parsed = makeCorrection(lists).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(firstIssue(parsed.error));
  return act(staff, (tx) => correctCandidate(tx, staff, id, parsed.data), "Another candidate already has this mobile number.");
}

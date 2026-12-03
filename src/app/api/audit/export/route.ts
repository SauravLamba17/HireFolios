import { AUDIT_CSV_MAX, auditRows, metaText, parseAuditFilters } from "@/lib/audit-query";
import { formatDateTimeIST } from "@/lib/ist";
import { toCsv } from "@/lib/exports";
import { requireStaffApi } from "@/lib/session";
import { audit } from "@/lib/staff";
import { db } from "@/db";

// CSV of the audit log with the viewer's filters (admin). The export itself is audited.
export async function GET(req: Request) {
  const { staff, error } = await requireStaffApi(req, "audit");
  if (error) return error;
  const f = parseAuditFilters(Object.fromEntries(new URL(req.url).searchParams));
  const rows = await auditRows(staff.tenantId, f, AUDIT_CSV_MAX, 0);
  const csv = toCsv(
    [
      // QA-041: the same as the screen (IST, names), plus the ids for tracing
      { header: "When (IST)", width: 0, value: (r: (typeof rows)[number]) => formatDateTimeIST(r.at) },
      { header: "Action", width: 0, value: (r) => r.action },
      { header: "By", width: 0, value: (r) => r.actor ?? (r.actorId ? "(removed user)" : "System") },
      { header: "Record", width: 0, value: (r) => r.entityType },
      { header: "Record id", width: 0, value: (r) => r.entityId },
      { header: "Details", width: 0, value: (r) => metaText(r.meta) },
      { header: "By (id)", width: 0, value: (r) => r.actorId ?? "" },
    ],
    rows,
  );
  await audit(db, { tenantId: staff.tenantId, actorUserId: staff.id, action: "export.download", entityType: "audit_log", entityId: null, meta: { kind: "audit", rows: rows.length } });
  return new Response(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="audit-${f.from}-to-${f.to}.csv"`, "cache-control": "no-store" },
  });
}

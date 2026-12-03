import type { Metadata } from "next";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { jobs } from "@/db/schema";
import { uploadLimits } from "@/lib/config";
import { config } from "@/lib/config";
import { getOptionLists } from "@/lib/lists-db";
import { getActiveNotice } from "@/lib/notice-db";
import { requireStaff } from "@/lib/session";
import { IntakeWizard } from "./intake-wizard";

export const metadata: Metadata = { title: "New candidate" };

// PC intake (webcam): Mobile → Details → Consent → CV → Photo → Save → Token.
export default async function IntakePage() {
  const staff = await requireStaff("intake");
  const c = config();
  if (c.STORAGE_DRIVER === "local" ? !c.UPLOAD_DIR : !c.S3_BUCKET) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-2xl font-semibold">New candidate</h1>
        <p role="alert" className="alert-error">
          File storage is not set up on the server (UPLOAD_DIR, or S3_BUCKET with STORAGE_DRIVER=s3, in the server&apos;s settings). Ask your admin.
        </p>
      </div>
    );
  }
  const [openJobs, lists, notice] = await Promise.all([
    db
      .select({ id: jobs.id, title: jobs.title })
      .from(jobs)
      .where(and(eq(jobs.tenantId, staff.tenantId), eq(jobs.status, "open")))
      .orderBy(asc(jobs.title)),
    getOptionLists(staff.tenantId),
    getActiveNotice(staff.tenantId),
  ]);
  return (
    <IntakeWizard
      draftKey={staff.id}
      jobs={openJobs}
      lists={lists}
      notice={{ version: notice.version, effectiveDate: notice.effectiveDate, text: notice.rendered }} // frozen at publishing: settings changed later never alter it (QA-007)
      limits={uploadLimits()}
    />
  );
}

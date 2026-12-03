import Link from "next/link";
import { noticeOutdated } from "@/lib/notice-db";
import { getStaff } from "@/lib/session";
import { SettingsTabs } from "./settings-tabs";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const staff = await getStaff();
  // QA-007: the notice in use is frozen; when the company name or a retention period changes, ask for a new version.
  const outdated = staff ? await noticeOutdated(staff.tenantId) : false;
  return (
    <div className="space-y-6">
      <SettingsTabs />
      {outdated && (
        <p role="status" className="max-w-3xl rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950" data-testid="notice-outdated">
          <strong>Company name, retention or talent-pool period changed: publish an updated privacy notice?</strong> Candidates still see the notice as it was published,
          with the old figures. <Link href="/dashboard/settings/notice" className="font-medium underline">Open Privacy notice</Link>, start a draft and
          publish it.
        </p>
      )}
      {children}
    </div>
  );
}

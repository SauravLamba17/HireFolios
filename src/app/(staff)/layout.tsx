import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CandidateScreenGuard } from "@/components/hand-back";
import { Header } from "@/components/header";
import { NotAllowedNotice } from "@/components/not-allowed-notice";
import { getStaff, HANDBACK_PAGE } from "@/lib/session";

// Every page in this group calls requireStaff(permission) itself (which also enforces the
// temporary-password rule). The layout only needs a signed-in user, so /account/password can render.
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const staff = await getStaff();
  if (!staff) redirect("/login");
  if (staff.candidateScreen) redirect(HANDBACK_PAGE); // QA-101: the screen is with a candidate
  return (
    <>
      <CandidateScreenGuard />
      <Header staff={staff} />
      <main className="mx-auto max-w-6xl px-4 py-8 2xl:max-w-7xl">
        <Suspense>
          <NotAllowedNotice />
        </Suspense>
        {children}
      </main>
    </>
  );
}

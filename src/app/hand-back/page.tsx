import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HandBackScreen } from "@/components/hand-back";
import { getStaff, homePath } from "@/lib/session";

export const metadata: Metadata = { title: "Please hand the screen back" };

// QA-101: where every staff page goes while the consent screen is turned to a candidate. Candidate-facing: no header,
// no names, nothing from the staff pages; only HR's password turns it off.
export default async function HandBackPage() {
  const staff = await getStaff();
  if (!staff) redirect("/login");
  return <HandBackScreen locked={staff.candidateScreen} home={homePath(staff.role)} />;
}

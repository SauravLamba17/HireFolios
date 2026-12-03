import { z } from "zod";
import { badRequest } from "@/lib/api";
import { lockScreen, releaseScreen, signOutScreen, unlockScreen } from "@/lib/candidate-screen";
import { can, requireStaffApi } from "@/lib/session";

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("lock") }),
  z.object({ action: z.literal("release") }),
  z.object({ action: z.literal("unlock"), password: z.string().max(200) }),
  z.object({ action: z.literal("sign_out") }),
]);

// QA-101: the consent screen turned to a candidate (src/lib/candidate-screen.ts). The one API that works while it is on.
export async function POST(req: Request) {
  const { staff, error } = await requireStaffApi(req, undefined, { whileCandidateScreen: true });
  if (error) return error;
  const parsed = Action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("Unknown action");
  const a = parsed.data;
  if (a.action === "unlock") {
    const result = await unlockScreen(staff, a.password);
    if (result === "unlocked") return Response.json({ ok: true });
    if (result === "signed_out") return Response.json({ error: "Too many wrong passwords. You are signed out; sign in again later.", signedOut: true }, { status: 401 });
    return Response.json({ error: "That password is not right." }, { status: 400 });
  }
  if (a.action === "sign_out") {
    await signOutScreen(staff);
    return Response.json({ ok: true });
  }
  if (!can(staff.role, "intake")) return Response.json({ error: "Not allowed" }, { status: 403 });
  await (a.action === "lock" ? lockScreen(staff) : releaseScreen(staff));
  return Response.json({ ok: true });
}

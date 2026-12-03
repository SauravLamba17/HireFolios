import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

const handler = toNextJsHandler(auth);
export const POST = handler.POST;

// QA-101: while the screen is with a candidate, the session details (HR's name, email, sessions) are not handed out.
export async function GET(req: Request) {
  const got = await auth.api.getSession({ headers: req.headers }).catch(() => null);
  if (got?.session.candidateScreenAt) return Response.json({ error: "The screen is with a candidate." }, { status: 423 });
  return handler.GET(req);
}

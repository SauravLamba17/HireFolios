import "server-only";
// QA-101: "the candidate has the screen". Set on the HR session (sessions.candidate_screen_at) when the consent screen
// opens, so a reload, a second tab, a typed address or the back button gets only the hand-back screen (requireStaff /
// requireStaffApi). Cleared when consent is done or the candidate is cancelled (release), or by HR's password (unlock).
// Wrong passwords count towards the normal account lockout; when it locks, this browser is signed out.
import { and, eq, isNotNull } from "drizzle-orm";
import { verifyPassword } from "better-auth/crypto";
import { db } from "@/db";
import { accounts, sessions, users } from "@/db/schema";
import { countWrongPassword } from "@/lib/auth";
import type { Staff } from "@/lib/session";
import { audit } from "@/lib/staff";

const entry = (staff: Staff, action: string) => ({ tenantId: staff.tenantId, actorUserId: staff.id, action, entityType: "user", entityId: staff.id });

export async function lockScreen(staff: Staff) {
  await db.update(sessions).set({ candidateScreenAt: new Date() }).where(eq(sessions.id, staff.sessionId));
  if (!staff.candidateScreen) await audit(db, entry(staff, "candidate_screen.lock"));
}

export async function releaseScreen(staff: Staff) {
  const done = await db
    .update(sessions)
    .set({ candidateScreenAt: null })
    .where(and(eq(sessions.id, staff.sessionId), isNotNull(sessions.candidateScreenAt)))
    .returning({ id: sessions.id });
  if (done.length) await audit(db, entry(staff, "candidate_screen.release"));
}

/** "Not you? Sign out" on the hand-back screen: ends this sign-in (nothing is shown); someone else can then sign in. */
export async function signOutScreen(staff: Staff) {
  await db.delete(sessions).where(eq(sessions.id, staff.sessionId));
  await audit(db, entry(staff, "candidate_screen.sign_out"));
}

export type UnlockResult = "unlocked" | "wrong" | "signed_out";

/** HR's own password turns the candidate screen off. Too many wrong ones lock the account and sign this browser out. */
export async function unlockScreen(staff: Staff, password: string): Promise<UnlockResult> {
  const [u] = await db
    .select({ hash: accounts.password, lockedUntil: users.lockedUntil })
    .from(users)
    .leftJoin(accounts, and(eq(accounts.userId, users.id), eq(accounts.providerId, "credential")))
    .where(eq(users.id, staff.id));
  const locked = Boolean(u?.lockedUntil && u.lockedUntil > new Date());
  const right = !locked && Boolean(u?.hash && password && (await verifyPassword({ hash: u.hash, password })));
  if (right) {
    await db.update(sessions).set({ candidateScreenAt: null }).where(eq(sessions.id, staff.sessionId));
    await db.update(users).set({ failedSignIns: 0 }).where(eq(users.id, staff.id));
    await audit(db, entry(staff, "candidate_screen.unlock"));
    return "unlocked";
  }
  if (locked || (await countWrongPassword({ id: staff.id, tenantId: staff.tenantId }, "candidate_screen.unlock_failed"))) {
    await db.delete(sessions).where(eq(sessions.id, staff.sessionId));
    await audit(db, entry(staff, "candidate_screen.signed_out"));
    return "signed_out";
  }
  return "wrong";
}

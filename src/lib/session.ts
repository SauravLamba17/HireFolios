import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { roleEnum } from "@/db/schema";
import { auth } from "@/lib/auth";
import { config } from "@/lib/config";
import { HANDBACK_PAGE } from "@/lib/hand-back";
import { clientIp, RateLimiter } from "@/lib/net";
import { requestOrigin } from "@/lib/origin";
import { addressAllowed } from "@/lib/security-settings";

export type Role = (typeof roleEnum.enumValues)[number];
export type Permission =
  | "dashboard" // candidate list / dashboard home
  | "candidates" // any candidate's profile and files (interviewers: only their own, see src/lib/access.ts)
  | "intake"
  | "settings"
  | "users"
  | "drive" // see today's drive board
  | "driveManage" // act on it: panels, assign, no-show, end of day
  | "interview" // /interview workspace (needs a panel on today's drive)
  | "override" // move any stage / change outcome, with a reason
  | "resume" // put an on-hold candidate back in the queue
  | "tv" // lobby screen
  | "offer" // record offers, mark joined
  | "export" // Excel / CSV downloads
  | "reports"
  | "privacy" // rights requests (access, correction, erasure, grievance)
  | "audit" // audit log viewer
  | "rediscovery" // Phase 3.6: quick-look, tags, suggestions, contact log, call-backs, pool, bulk lists, pushes (HR-only data)
  | "contactUnblock"; // clear a candidate's "do not contact" (admin)

// The one permission map. Every role must be listed (TypeScript enforces it).
export const ROLES = {
  admin: ["dashboard", "candidates", "intake", "settings", "users", "drive", "driveManage", "interview", "override", "resume", "tv", "offer", "export", "reports", "privacy", "audit", "rediscovery", "contactUnblock"],
  hr: ["dashboard", "candidates", "intake", "drive", "driveManage", "resume", "tv", "offer", "export", "reports", "privacy", "rediscovery"],
  interviewer: ["interview"],
  manager: ["dashboard", "candidates", "drive", "interview", "override", "resume", "tv", "offer", "reports", "rediscovery"],
  display: ["tv"],
} as const satisfies Record<Role, readonly Permission[]>;

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  hr: "HR",
  interviewer: "Interviewer",
  manager: "Manager",
  display: "Lobby TV (display)",
};

export const isRole = (v: unknown): v is Role => typeof v === "string" && v in ROLES;

export const can = (role: Role, permission: Permission) =>
  (ROLES[role] as readonly Permission[]).includes(permission);

const HOME: Record<Role, string> = { admin: "/dashboard", hr: "/intake", interviewer: "/interview", manager: "/dashboard", display: "/tv" };
export const homePath = (role: Role) => HOME[role];

export type Staff = {
  id: string;
  name: string;
  email: string;
  role: Role;
  tenantId: string;
  /** Temporary password from an admin: nothing but /account/password until it is changed. */
  mustChangePassword: boolean;
  /** Authenticator-app two-factor is set up (Phase 5). */
  twoFactorEnabled: boolean;
  /** This browser's sign-in (Better Auth session row). */
  sessionId: string;
  /** QA-101: the consent screen is turned to a candidate in this browser; only the hand-back screen until HR unlocks it. */
  candidateScreen: boolean;
};

export const PASSWORD_PAGE = "/account/password";
export const SECURITY_PAGE = "/account/security";
export const BLOCKED_PAGE = "/not-allowed";
export { HANDBACK_PAGE };

/** Roles that must set up two-factor before using the app (TWO_FACTOR_REQUIRED_ROLES, e.g. "admin,hr" on AWS). */
export function twoFactorRequired(role: Role) {
  const roles = (config().TWO_FACTOR_REQUIRED_ROLES ?? "").split(",").map((r) => r.trim());
  return roles.includes(role);
}
export const needsTwoFactorSetup = (s: Staff) => !s.twoFactorEnabled && twoFactorRequired(s.role);

async function staffFrom(h: Headers): Promise<Staff | null> {
  const got = await auth.api.getSession({ headers: h });
  const u = got?.user;
  if (!got || !u || !u.active || !u.tenantId || !isRole(u.role)) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    tenantId: u.tenantId,
    mustChangePassword: u.mustChangePassword === true,
    twoFactorEnabled: (u as { twoFactorEnabled?: boolean }).twoFactorEnabled === true,
    sessionId: got.session.id,
    candidateScreen: Boolean(got.session.candidateScreenAt),
  };
}

/** Signed-in, active staff member for this request, or null. Does not check the password rule. */
export const getStaff = cache(async () => staffFrom(await headers()));

/**
 * Pages: signed-out → /login, candidate screen → /hand-back, temporary password → /account/password,
 * missing permission → the role's home page.
 */
export async function requireStaff(permission?: Permission): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect("/login");
  if (staff.candidateScreen) redirect(HANDBACK_PAGE);
  if (staff.mustChangePassword) redirect(PASSWORD_PAGE);
  if (needsTwoFactorSetup(staff)) redirect(SECURITY_PAGE);
  // the lobby TV may be used only from the office when the allow-list is on (Settings → Security)
  if (staff.role === "display" && !(await addressAllowed(staff.tenantId, clientIp(await headers())))) redirect(BLOCKED_PAGE);
  // QA-040: the start page says why (never on the lobby TV, which faces candidates)
  if (permission && !can(staff.role, permission)) redirect(staff.role === "display" ? homePath(staff.role) : `${homePath(staff.role)}?notAllowed=1`);
  return staff;
}

// Requests per signed-in person per minute (API_RATE_LIMIT_PER_MINUTE), in this process. Generous for real use
// (the drive board, quick-look typing); stops a stolen session or a script from scraping the candidate list.
const g = globalThis as unknown as { apiLimiter?: RateLimiter };
const apiLimiter = () => (g.apiLimiter ??= new RateLimiter(config().API_RATE_LIMIT_PER_MINUTE, 60_000));

// CSRF guard for writes: browsers send Origin on cross-site POST/PATCH/DELETE.
function isCrossSite(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return false;
  const origin = req.headers.get("origin");
  return origin !== null && origin !== requestOrigin(req);
}

/**
 * API routes: `const { staff, error } = await requireStaffApi(req, "users"); if (error) return error;`
 * While the candidate screen is on (QA-101) every API answers 423, except the one that turns it off (`whileCandidateScreen`).
 */
export async function requireStaffApi(
  req: Request,
  permission?: Permission,
  opts: { whileCandidateScreen?: boolean } = {},
): Promise<{ staff: Staff; error?: never } | { staff?: never; error: Response }> {
  if (isCrossSite(req)) return { error: Response.json({ error: "Cross-site request blocked" }, { status: 403 }) };
  const staff = await staffFrom(req.headers);
  if (!staff) return { error: Response.json({ error: "Not signed in" }, { status: 401 }) };
  if (staff.candidateScreen && !opts.whileCandidateScreen) {
    return { error: Response.json({ error: "The screen is with a candidate. HR: unlock it with your password first." }, { status: 423 }) };
  }
  if (staff.mustChangePassword) {
    return { error: Response.json({ error: "Change your temporary password first." }, { status: 403 }) };
  }
  if (needsTwoFactorSetup(staff)) {
    return { error: Response.json({ error: "Set up two-factor sign-in first (your account → Security)." }, { status: 403 }) };
  }
  if (!apiLimiter().hit(staff.id)) {
    return { error: Response.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429, headers: { "retry-after": "60" } }) };
  }
  if (staff.role === "display" && !(await addressAllowed(staff.tenantId, clientIp(req.headers)))) {
    return { error: Response.json({ error: "Not allowed from this network" }, { status: 403 }) };
  }
  if (permission && !can(staff.role, permission)) {
    return { error: Response.json({ error: "Not allowed" }, { status: 403 }) };
  }
  return { staff };
}

// Rights requests (DPDP): log, track, and act — access (ZIP), correction (edit), erasure (same code as the
// deletion job), grievance (notes only). Audit rows hold ids and codes only.
import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { zipSync, strToU8 } from "fflate";
import { db, type Tx } from "@/db";
import { applications, candidateFiles, candidates, consents, dsrRequests, jobs, otherOffers, queueEvents, scorecards, stages } from "@/db/schema";
import { searchTextFor } from "@/lib/candidate-search";
import { extensionOf } from "@/lib/files";
import { storage } from "@/lib/storage";
import { FlowError, NotFoundError } from "@/lib/flow";
import { eraseCandidateRows } from "@/lib/purge";
import type { CorrectionData } from "@/lib/intake";
import { APP_UTC_OFFSET, formatDateTimeIST, formatDayIST, todayIST } from "@/lib/ist";
import { formatLpa } from "@/lib/money";
import { OFFER_STATUS_LABELS, OUTCOME_LABELS, type DsrKind } from "@/lib/options";
import { withdrawConsent } from "@/lib/rediscovery/actions";
import { lpaToRupees } from "@/lib/money";
import { primaryFirst } from "@/lib/rediscovery/summary";
import { dsrDueAt } from "@/lib/retention";
import type { Staff } from "@/lib/session";
import { audit } from "@/lib/staff";

export async function createRequest(
  tx: Tx,
  staff: Staff,
  input: { kind: DsrKind; mobile: string | null; requesterName: string; requesterContact: string | null; receivedOn: string; notes: string | null },
) {
  let candidateId: string | null = null;
  if (input.mobile) {
    const [c] = await tx.select({ id: candidates.id }).from(candidates).where(and(eq(candidates.tenantId, staff.tenantId), eq(candidates.mobile, input.mobile)));
    if (!c) throw new FlowError("No candidate with that mobile number. Leave it empty to log the request without one.");
    candidateId = c.id;
  }
  const receivedAt = new Date(`${input.receivedOn}T12:00:00${APP_UTC_OFFSET}`);
  const [row] = await tx
    .insert(dsrRequests)
    .values({
      tenantId: staff.tenantId,
      candidateId,
      kind: input.kind,
      requestedAt: receivedAt,
      dueAt: dsrDueAt(receivedAt),
      requesterName: input.requesterName,
      requesterContact: input.requesterContact,
      notes: input.notes,
      createdBy: staff.id,
    })
    .returning({ id: dsrRequests.id });
  await audit(tx, { tenantId: staff.tenantId, actorUserId: staff.id, action: "dsr.create", entityType: "dsr_request", entityId: row.id, meta: { kind: input.kind, candidateId } });
  return row.id;
}

async function lockRequest(tx: Tx, staff: Staff, id: string) {
  const [r] = await tx.select().from(dsrRequests).where(and(eq(dsrRequests.id, id), eq(dsrRequests.tenantId, staff.tenantId))).for("update");
  if (!r) throw new NotFoundError("Request not found");
  return r;
}

export async function updateRequest(tx: Tx, staff: Staff, id: string, input: { status: "open" | "in_progress" | "completed" | "rejected"; resolution: string | null }) {
  const r = await lockRequest(tx, staff, id);
  const closed = input.status === "completed" || input.status === "rejected";
  await tx
    .update(dsrRequests)
    .set({ status: input.status, resolution: input.resolution, resolvedAt: closed ? (r.resolvedAt ?? new Date()) : null, handledBy: staff.id })
    .where(eq(dsrRequests.id, id));
  await audit(tx, { tenantId: staff.tenantId, actorUserId: staff.id, action: "dsr.update", entityType: "dsr_request", entityId: id, meta: { status: input.status } });
}

/** Erasure request → delete the candidate now (same deletion code as the retention job). Returns file keys to unlink after commit. */
export async function eraseForRequest(tx: Tx, staff: Staff, id: string): Promise<string[]> {
  const r = await lockRequest(tx, staff, id);
  if (r.kind !== "erasure") throw new FlowError("Only erasure requests can erase data.");
  if (!r.candidateId) throw new FlowError("This request has no candidate (already erased, or none linked).");
  const joined = await tx.$count(applications, and(eq(applications.candidateId, r.candidateId), eq(applications.outcome, "joined")));
  if (joined) throw new FlowError("This person joined as an employee. Handle their records through HR, not here.");
  const candidateId = r.candidateId;
  const keys = await eraseCandidateRows(tx, staff.tenantId, candidateId);
  await tx
    .update(dsrRequests)
    .set({ status: "completed", resolvedAt: new Date(), handledBy: staff.id, resolution: r.resolution ?? "Erased all data and files." })
    .where(eq(dsrRequests.id, id));
  await audit(tx, { tenantId: staff.tenantId, actorUserId: staff.id, action: "candidate.erase", entityType: "candidate", entityId: candidateId, meta: { requestId: id, files: keys.length } });
  return keys;
}

/** Withdrawal request → withdraw the talent-pool consent now (same action as on the profile) and complete the request. */
export async function withdrawForRequest(tx: Tx, staff: Staff, id: string) {
  const r = await lockRequest(tx, staff, id);
  if (r.kind !== "withdraw_consent") throw new FlowError("Only a withdrawal request can withdraw consent.");
  if (!r.candidateId) throw new FlowError("This request has no candidate linked.");
  await withdrawConsent(tx, staff, r.candidateId, { day: todayIST() });
  await tx
    .update(dsrRequests)
    .set({ status: "completed", resolvedAt: new Date(), handledBy: staff.id, resolution: r.resolution ?? "Talent-pool consent withdrawn." })
    .where(eq(dsrRequests.id, id));
}

/** Access request → ZIP of everything held about the candidate: summary.txt (plain words, IST), data.json, photos and CV files. */
export async function accessZip(staff: Staff, id: string): Promise<{ zip: Uint8Array; name: string }> {
  const [r] = await db.select().from(dsrRequests).where(and(eq(dsrRequests.id, id), eq(dsrRequests.tenantId, staff.tenantId)));
  if (!r) throw new NotFoundError("Request not found");
  if (!r.candidateId) throw new FlowError("This request has no candidate linked.");
  const t = staff.tenantId;
  const cid = r.candidateId;
  const [c] = await db.select().from(candidates).where(and(eq(candidates.id, cid), eq(candidates.tenantId, t)));
  if (!c) throw new NotFoundError("Candidate not found");
  const [visits, consentRows, files, rounds, events] = await Promise.all([
    db
      .select({
        token: applications.token,
        day: applications.tokenDate,
        position: jobs.title,
        stage: stages.name,
        outcome: applications.outcome,
        rejectReason: applications.rejectReason,
        source: applications.source,
        decidedAt: applications.decidedAt,
        offerStatus: applications.offerStatus,
        offeredCtc: applications.offeredCtc,
        joiningDate: applications.joiningDate,
        joinedOn: applications.joinedOn,
        deleteDataAfter: applications.purgeAfter,
        deletePhotoAfter: applications.photoPurgeAfter,
      })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .innerJoin(stages, eq(stages.id, applications.currentStageId))
      .where(and(eq(applications.tenantId, t), eq(applications.candidateId, cid)))
      .orderBy(asc(applications.createdAt)),
    db
      .select({ acceptedAt: consents.acceptedAt, noticeVersion: consents.noticeVersion, language: consents.language, talentPool: consents.talentPool, whatsapp: consents.whatsapp, withdrawnAt: consents.withdrawnAt })
      .from(consents)
      .where(and(eq(consents.tenantId, t), eq(consents.candidateId, cid))),
    db
      .select({ id: candidateFiles.id, kind: candidateFiles.kind, key: candidateFiles.storageKey, type: candidateFiles.mimeType, pageNo: candidateFiles.pageNo })
      .from(candidateFiles)
      .where(and(eq(candidateFiles.tenantId, t), eq(candidateFiles.candidateId, cid), sql`${candidateFiles.deletedAt} is null`)),
    db
      .select({ stage: stages.name, scores: scorecards.scores, overall: scorecards.overall, decision: scorecards.decision, rejectReason: scorecards.rejectReason, notes: scorecards.comments, at: scorecards.updatedAt })
      .from(scorecards)
      .innerJoin(applications, eq(applications.id, scorecards.applicationId))
      .innerJoin(stages, eq(stages.id, scorecards.stageId))
      .where(and(eq(applications.tenantId, t), eq(applications.candidateId, cid))),
    db
      .select({ event: queueEvents.event, stage: stages.name, at: queueEvents.createdAt })
      .from(queueEvents)
      .innerJoin(applications, eq(applications.id, queueEvents.applicationId))
      .leftJoin(stages, eq(stages.id, queueEvents.stageId))
      .where(and(eq(applications.tenantId, t), eq(applications.candidateId, cid), ne(queueEvents.event, "returned"))),
  ]);
  const { searchText: _s, tenantId: _t, ...profile } = c;
  void _s;
  void _t;
  const data = {
    exportedAt: new Date().toISOString(),
    note: "Everything this recruitment system holds about you. Money is in rupees per year. Times are UTC (ISO 8601).",
    profile,
    visits,
    interviewRounds: rounds,
    queueHistory: events,
    consents: consentRows,
    files: files.map((f) => ({ file: `files/${f.kind}-${f.pageNo ?? 1}-${f.id.slice(0, 8)}.${extensionOf(f.type)}`, kind: f.kind })),
  };
  // QA-043: a plain-text summary a candidate can read (IST dates, words instead of codes); data.json has everything
  const day = (d: string | null) => (d ? formatDayIST(d) : "—");
  const when = (d: Date | null) => (d ? formatDateTimeIST(d) : "—");
  const summary = [
    "Your data held by this recruitment system",
    `Exported ${formatDateTimeIST(new Date())} (India time). Money is per year.`,
    "",
    `Name: ${c.fullName}`,
    `Mobile: ${c.mobile}`,
    `Email: ${c.email ?? "—"}`,
    `Date of birth: ${day(c.dateOfBirth)}`,
    `City: ${c.city ?? "—"}`,
    `Education: ${c.qualification ?? "—"}`,
    `Experience: ${c.experienceMonths === null ? "—" : `${Math.floor(c.experienceMonths / 12)} years ${c.experienceMonths % 12} months`}`,
    `Current / expected salary: ${formatLpa(c.currentCtc) ?? "—"} / ${formatLpa(c.expectedCtc) ?? "—"}`,
    `Skills: ${[...c.certifications, ...c.ehrSoftware, ...c.codingSpecialties, c.skills].filter(Boolean).join(", ") || "—"}`,
    "",
    "Visits:",
    ...visits.map((v) => `- ${day(v.day)}, token ${v.token}, ${v.position}: ${OUTCOME_LABELS[v.outcome] ?? v.outcome}${v.rejectReason ? ` (${v.rejectReason})` : ""}${v.offerStatus ? `, offer ${OFFER_STATUS_LABELS[v.offerStatus] ?? v.offerStatus}` : ""}; kept until ${when(v.deleteDataAfter)}`),
    "",
    "Consents:",
    ...consentRows.map((k) => `- ${when(k.acceptedAt)}: notice ${k.noticeVersion}${k.talentPool ? ", talent pool" : ""}${k.whatsapp ? ", WhatsApp" : ""}${k.withdrawnAt ? `; withdrawn ${when(k.withdrawnAt)}` : ""}`),
    "",
    `Interview rounds: ${rounds.length}. Files: ${files.length} (in the files folder).`,
  ].join("\r\n");
  const out: Record<string, Uint8Array> = { "summary.txt": strToU8(summary), "data.json": strToU8(JSON.stringify(data, null, 2)) };
  for (const [i, f] of files.entries()) {
    const bytes = await storage().get(f.key); // a storage outage fails the export (never a ZIP silently missing files)
    if (bytes) out[data.files[i].file] = bytes;
  }
  await audit(db, { tenantId: t, actorUserId: staff.id, action: "dsr.access_export", entityType: "dsr_request", entityId: id, meta: { candidateId: cid, files: files.length } });
  return { zip: zipSync(out, { level: 6 }), name: `data-request-${id.slice(0, 8)}.zip` };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const rupees = (lpa: number | null | undefined) => (lpa === undefined ? undefined : lpa === null ? null : lpaToRupees(lpa));

/**
 * Correction (QA-039): any detail HR typed at intake: identity, education, experience, CTC, notice, languages,
 * certifications, software, specialties, shift / voice, typing, skills; source and HR notes of the visit that describes
 * the person now (primaryFirst); their other offer in hand. Only fields sent are corrected. The search text is rebuilt;
 * the audit log and the rights-request log name the fields changed, never their values. Returns those field names.
 */
export async function correctCandidate(tx: Tx, staff: Staff, id: string, d: CorrectionData): Promise<{ changed: string[] }> {
  const t = staff.tenantId;
  const [c] = await tx.select().from(candidates).where(and(eq(candidates.id, id), eq(candidates.tenantId, t))).for("update");
  if (!c) throw new NotFoundError("Candidate not found");
  if ((d.experienceYears === undefined) !== (d.experienceMonths === undefined)) throw new FlowError("Give both years and months of experience.");
  const want: Partial<typeof candidates.$inferInsert> = {
    fullName: d.fullName,
    mobile: d.mobile,
    email: d.email,
    city: d.city,
    dateOfBirth: d.dateOfBirth,
    qualification: d.education,
    experienceMonths: d.experienceYears === undefined ? undefined : d.experienceYears * 12 + d.experienceMonths!,
    currentCtc: rupees(d.currentCtcLpa),
    expectedCtc: rupees(d.expectedCtcLpa),
    noticeDays: d.noticeDays,
    languages: d.languages,
    skills: d.skills,
    certifications: d.certifications,
    codingSpecialties: d.codingSpecialties,
    ehrSoftware: d.ehrSoftware,
    nightShiftOk: d.nightShiftOk,
    voiceProcess: d.voiceProcess,
    typingWpm: d.typingWpm,
  };
  const set = Object.fromEntries(Object.entries(want).filter(([k, v]) => v !== undefined && !same(c[k as keyof typeof c], v)));
  const changed = Object.keys(set).map((k) => (k === "qualification" ? "education" : k));
  if (changed.length) {
    await tx
      .update(candidates)
      .set({ ...set, searchText: searchTextFor({ ...c, ...set }), updatedAt: new Date() })
      .where(eq(candidates.id, id));
  }

  // Source and HR notes: on the visit that describes the person now.
  let visitId: string | null = null;
  if (d.source !== undefined || d.hrNotes !== undefined) {
    const visits = await tx
      .select({ id: applications.id, day: applications.tokenDate, createdAt: applications.createdAt, outcome: applications.outcome, offerStatus: applications.offerStatus, source: applications.source, hrNotes: applications.hrNotes })
      .from(applications)
      .where(and(eq(applications.tenantId, t), eq(applications.candidateId, id)));
    const v = primaryFirst(visits)[0];
    const fix = v && Object.fromEntries(Object.entries({ source: d.source, hrNotes: d.hrNotes }).filter(([k, val]) => val !== undefined && !same(v[k as "source" | "hrNotes"], val)));
    if (v && Object.keys(fix).length) {
      await tx.update(applications).set(fix).where(eq(applications.id, v.id));
      changed.push(...Object.keys(fix));
      visitId = v.id;
    }
  }

  // Other offer in hand: the latest one is corrected, added, or removed when cleared.
  if (d.otherOffer !== undefined) {
    const [o] = await tx
      .select({ id: otherOffers.id, company: otherOffers.company, offeredCtc: otherOffers.offeredCtc, joiningDate: otherOffers.joiningDate })
      .from(otherOffers)
      .where(and(eq(otherOffers.tenantId, t), eq(otherOffers.candidateId, id)))
      .orderBy(desc(otherOffers.notedOn), desc(otherOffers.createdAt))
      .limit(1);
    const next = d.otherOffer && { company: d.otherOffer.company, offeredCtc: rupees(d.otherOffer.offeredCtcLpa) ?? null, joiningDate: d.otherOffer.joiningDate };
    if (next && o && !same([o.company, o.offeredCtc, o.joiningDate], [next.company, next.offeredCtc, next.joiningDate])) {
      await tx.update(otherOffers).set(next).where(eq(otherOffers.id, o.id));
      changed.push("otherOffer");
    } else if (next && !o) {
      await tx.insert(otherOffers).values({ tenantId: t, candidateId: id, ...next, notedOn: todayIST(), createdBy: staff.id });
      changed.push("otherOffer");
    } else if (!next && o) {
      await tx.delete(otherOffers).where(eq(otherOffers.id, o.id));
      changed.push("otherOffer");
    }
  }
  if (!changed.length) return { changed };

  // Rights-request log: completes an open correction request of this person, or records this one as done.
  const resolution = `Corrected: ${changed.join(", ")}`;
  const [open] = await tx
    .select({ id: dsrRequests.id })
    .from(dsrRequests)
    .where(and(eq(dsrRequests.tenantId, t), eq(dsrRequests.candidateId, id), eq(dsrRequests.kind, "correction"), inArray(dsrRequests.status, ["open", "in_progress"])))
    .orderBy(asc(dsrRequests.requestedAt))
    .limit(1);
  const now = new Date();
  const [dsr] = open
    ? await tx.update(dsrRequests).set({ status: "completed", resolvedAt: now, resolution, handledBy: staff.id }).where(eq(dsrRequests.id, open.id)).returning({ id: dsrRequests.id })
    : await tx
        .insert(dsrRequests)
        .values({ tenantId: t, candidateId: id, kind: "correction", status: "completed", requestedAt: now, resolvedAt: now, resolution, handledBy: staff.id, createdBy: staff.id })
        .returning({ id: dsrRequests.id });
  await audit(tx, {
    tenantId: t,
    actorUserId: staff.id,
    action: "candidate.correct",
    entityType: "candidate",
    entityId: id,
    meta: { fields: changed.join(","), dsrRequestId: dsr.id, ...(visitId ? { applicationId: visitId } : {}) },
  });
  return { changed };
}

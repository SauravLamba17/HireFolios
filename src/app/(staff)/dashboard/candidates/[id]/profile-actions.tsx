"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { askConfirm } from "@/components/confirm-dialog";
import { CostFields, DeclineCategory, RejectReasonFields } from "@/components/reject-fields";
import { DetailsForm, detailsFromPrefill, toDetailsInput, type DetailsState } from "@/app/(staff)/intake/details-form";
import { makeCorrection, type Prefill } from "@/lib/intake";
import type { OptionLists } from "@/lib/lists";
import { formatDayIST } from "@/lib/ist";
import { OFFER_STATUS_LABELS, OUTCOME_LABELS } from "@/lib/options";
import type { CategoryOption, ReasonOption } from "@/lib/rediscovery/categories";
import { send } from "@/lib/send";

function useSend(applicationId: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function post(body: Record<string, unknown>, success: string) {
    setBusy(true);
    setMsg(null);
    const err = await send(`/api/applications/${applicationId}`, "POST", body);
    setMsg({ ok: !err, text: err ?? success });
    router.refresh();
    setBusy(false);
    return !err;
  }
  const box = msg && (
    <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "alert-success" : "alert-error"}>
      {msg.text}
    </p>
  );
  return { busy, post, box };
}

export function ResumeButton({ applicationId }: { applicationId: string }) {
  const { busy, post, box } = useSend(applicationId);
  return (
    <div className="space-y-2">
      <button type="button" disabled={busy} onClick={() => post({ action: "resume" }, "Back in today's queue.")} className="btn btn-primary">
        Resume: put back in today&apos;s queue
      </button>
      {box}
    </div>
  );
}

/** What the correction form starts from: the saved record, the visit that describes the person now, their other offer. */
export type CorrectionStart = Prefill & {
  mobile: string;
  source: string | null;
  hrNotes: string | null;
  other: { company: string | null; ctcLpa: number | null; joining: string | null } | null;
  visitLabel: string | null; // "token A-012, 02 Dec 2026": whose source / notes are corrected
};

/** Correction (QA-039): every detail typed at intake, same form and rules as intake. Lists include the record's own
 *  values (retired items stay valid). Logged as a correction request; audit and log name the fields only. */
export function CorrectDetails({ candidateId, lists, start }: { candidateId: string; lists: OptionLists; start: CorrectionStart }) {
  const router = useRouter();
  const schema = useMemo(() => makeCorrection(lists), [lists]);
  const [d, setD] = useState<DetailsState>(() => ({
    ...detailsFromPrefill(start, [], lists),
    source: start.source ?? "",
    hrNotes: start.hrNotes ?? "",
    otherCompany: start.other?.company ?? "",
    otherCtcLpa: start.other?.ctcLpa === null || start.other?.ctcLpa === undefined ? "" : String(start.other.ctcLpa),
    otherJoining: start.other?.joining ?? "",
  }));
  const [mobile, setMobile] = useState(start.mobile);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = { ...toDetailsInput(d), mobile }; // jobId is not part of a correction: the schema drops it
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const i of parsed.error.issues) errs[i.path[0] === "otherOffer" ? i.path.join(".") : String(i.path[0])] ??= i.message;
      setErrors(errs);
      setMsg({ ok: false, text: "Check the fields marked in red." });
      requestAnimationFrame(() => {
        const bad = formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]");
        (bad?.getAttribute("role") === "radiogroup" ? bad.querySelector<HTMLElement>("[tabindex='0']") : bad)?.focus();
      });
      return;
    }
    setErrors({});
    setBusy(true);
    setMsg(null);
    const err = await send(`/api/candidates/${candidateId}`, "PATCH", body);
    setMsg({ ok: !err, text: err ?? "Saved. The correction is logged under Privacy requests (field names only)." });
    router.refresh();
    setBusy(false);
  }
  return (
    <details className="card">
      <summary className="cursor-pointer font-semibold">Correct details</summary>
      <form ref={formRef} onSubmit={onSubmit} noValidate className="mt-4 space-y-6">
        <div className="max-w-sm">
          <label htmlFor="fix-mobile" className="label">Mobile</label>
          <input
            id="fix-mobile"
            type="tel"
            inputMode="numeric"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            aria-invalid={errors.mobile ? true : undefined}
            aria-describedby={errors.mobile ? "fix-mobile-error" : undefined}
            className="input"
          />
          {errors.mobile && <p id="fix-mobile-error" className="mt-1 text-sm font-medium text-red-700">{errors.mobile}</p>}
        </div>
        <DetailsForm value={d} onChange={(p) => setD((cur) => ({ ...cur, ...p }))} errors={errors} jobs={null} lists={lists} />
        {start.visitLabel && <p className="text-sm text-slate-600">Source and notes are those of the visit {start.visitLabel}.</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className="btn btn-primary">{busy ? "Saving…" : "Save corrections"}</button>
        </div>
        {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "alert-success" : "alert-error"}>{msg.text}</p>}
      </form>
    </details>
  );
}

/** After Selected: record the offer (CTC in LPA, joining date, status) and mark the candidate joined. */
export function OfferForm({
  applicationId,
  offer,
  canJoin,
  today,
  categories,
  expectedLpa,
}: {
  applicationId: string;
  offer: { status: string | null; offeredCtcLpa: number | null; joiningDate: string | null; declineCategory: string | null };
  canJoin: boolean;
  today: string;
  categories: CategoryOption[];
  expectedLpa: number | null;
}) {
  const { busy, post, box } = useSend(applicationId);
  const [status, setStatus] = useState(offer.status ?? "offered");
  const [declineCategory, setDeclineCategory] = useState(offer.declineCategory ?? "");
  const [cost, setCost] = useState<{ expectedLpa: number | null }>({ expectedLpa });
  const costCode = categories.find((c) => c.code === declineCategory)?.code === "cost";
  async function onOffer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const ctc = String(f.get("ctc") ?? "").trim();
    await post(
      {
        action: "offer",
        status,
        offeredCtcLpa: ctc === "" ? null : Number(ctc),
        joiningDate: String(f.get("joining") || "") || null,
        ...(status === "declined" ? { declineCategory: declineCategory || null, costExpectedLpa: costCode ? cost.expectedLpa : null } : {}),
      },
      "Offer saved.",
    );
  }
  async function onJoined(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = String(new FormData(e.currentTarget).get("joinedOn"));
    // QA-029: say so when the date is before the planned joining date
    const early = offer.joiningDate && d < offer.joiningDate ? `The planned joining date is ${formatDayIST(offer.joiningDate)}; this says ${formatDayIST(d)}. ` : "";
    if (!(await askConfirm({ title: "Mark this candidate as joined?", message: `${early}Their data is then kept as an employee record and never deleted automatically. This can't be undone.`, confirmLabel: "Mark joined" }))) return;
    await post({ action: "joined", joinedOn: d }, "Marked as joined.");
  }
  return (
    <section className="space-y-4 rounded-lg border border-green-200 bg-green-50/50 p-4" aria-label="Offer and joining">
      <h4 className="font-semibold text-green-950">Offer and joining</h4>
      <form onSubmit={onOffer} className="grid gap-3 md:grid-cols-4 md:items-end">
        <div>
          <label htmlFor="offer-status" className="label">Offer status</label>
          <select id="offer-status" name="status" required value={status} onChange={(e) => setStatus(e.target.value)} className="input">
            {Object.entries(OFFER_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="offer-ctc" className="label">Offered CTC (LPA)</label>
          <input id="offer-ctc" name="ctc" type="number" inputMode="decimal" min={0} max={100} step={0.01} defaultValue={offer.offeredCtcLpa ?? ""} className="input" />
        </div>
        <div>
          <label htmlFor="offer-joining" className="label">Joining date</label>
          <input id="offer-joining" name="joining" type="date" defaultValue={offer.joiningDate ?? ""} className="input" />
        </div>
        <button type="submit" disabled={busy} className="btn btn-secondary">Save offer</button>
        {status === "declined" && (
          <div className="space-y-3 md:col-span-4">
            <DeclineCategory id="offer-decline-cat" categories={categories} value={declineCategory} onChange={setDeclineCategory} />
            {costCode && <CostFields id="offer-cost" expectedLpa={expectedLpa} against={null} onChange={(v) => setCost({ expectedLpa: v.expectedLpa })} />}
          </div>
        )}
      </form>
      {canJoin && (
        <form onSubmit={onJoined} className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="joined-on" className="label">Joined on</label>
            <input id="joined-on" name="joinedOn" type="date" required max={today} defaultValue={offer.joiningDate && offer.joiningDate <= today ? offer.joiningDate : today} className="input" />
          </div>
          <button type="submit" disabled={busy} className="btn btn-primary">Mark joined</button>
        </form>
      )}
      {box}
    </section>
  );
}

/** Other offer in hand (HR only): company, CTC, joining date, noted date. Kept as history. */
export function OtherOfferForm({ candidateId, today }: { candidateId: string; today: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const ctc = String(f.get("ctc") ?? "").trim();
    setBusy(true);
    const err = await send(`/api/candidates/${candidateId}/rediscovery`, "POST", {
      action: "otherOffer",
      company: String(f.get("company") ?? ""),
      offeredCtcLpa: ctc === "" ? null : Number(ctc),
      joiningDate: String(f.get("joining") || "") || null,
      notedOn: String(f.get("noted") || today),
    });
    setMsg({ ok: !err, text: err ?? "Other offer saved." });
    if (!err) form.reset();
    router.refresh();
    setBusy(false);
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-3 md:grid-cols-5 md:items-end" aria-label="Add another offer">
      <div className="md:col-span-2">
        <label htmlFor="oo-company" className="label">Company</label>
        <input id="oo-company" name="company" maxLength={100} className="input" />
      </div>
      <div>
        <label htmlFor="oo-ctc" className="label">Offered CTC (LPA)</label>
        <input id="oo-ctc" name="ctc" type="number" inputMode="decimal" min={0} max={100} step={0.01} className="input" />
      </div>
      <div>
        <label htmlFor="oo-joining" className="label">Their joining date</label>
        <input id="oo-joining" name="joining" type="date" className="input" />
      </div>
      <div>
        <label htmlFor="oo-noted" className="label">Noted on</label>
        <input id="oo-noted" name="noted" type="date" max={today} defaultValue={today} className="input" />
      </div>
      <div className="md:col-span-5">
        <button type="submit" disabled={busy} className="btn btn-secondary">Add other offer</button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`md:col-span-5 ${msg.ok ? "alert-success" : "alert-error"}`}>{msg.text}</p>}
    </form>
  );
}

/** Manager / admin: move to any stage, or set any outcome, with a mandatory reason (audited). */
export function OverrideForm({ applicationId, stages, reasons, categories, expectedLpa, offeredLpa }: {
  applicationId: string;
  stages: { id: string; name: string }[];
  reasons: ReasonOption[];
  categories: CategoryOption[];
  expectedLpa: number | null;
  offeredLpa: number | null;
}) {
  const { busy, post, box } = useSend(applicationId);
  const [outcome, setOutcome] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [category, setCategory] = useState("");
  const [cost, setCost] = useState<{ expectedLpa: number | null; budgetLpa: number | null }>({ expectedLpa, budgetLpa: null });
  const isCost = (outcome === "rejected" && reasons.find((r) => r.label === rejectReason)?.isCost) || (outcome === "offer_declined" && category === "cost");

  async function onStage(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    if (await post({ action: "moveStage", stageId: f.get("stageId"), reason: f.get("reason") }, "Moved. The candidate is waiting on today's board.")) form.reset();
  }
  async function onOutcome(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const ok = await post(
      {
        action: "setOutcome",
        outcome,
        rejectReason: outcome === "rejected" ? rejectReason || null : null,
        reason: f.get("reason"),
        category: outcome === "offer_declined" ? category || null : null,
        ...(isCost ? { costExpectedLpa: cost.expectedLpa, costBudgetLpa: cost.budgetLpa } : {}),
      },
      "Outcome changed.",
    );
    if (ok) {
      form.reset();
      setOutcome("");
      setRejectReason("");
      setCategory("");
    }
  }

  return (
    <details className="rounded-lg border border-amber-200 bg-amber-50/50 p-3">
      <summary className="cursor-pointer font-semibold text-amber-950">Manager override</summary>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <form onSubmit={onStage} className="space-y-2" aria-label="Move to a stage">
          <label htmlFor="ov-stage" className="label">Move to stage</label>
          <select id="ov-stage" name="stageId" required defaultValue="" className="input">
            <option value="" disabled>Choose…</option>
            {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <label htmlFor="ov-stage-reason" className="label">Reason</label>
          <input id="ov-stage-reason" name="reason" required minLength={3} maxLength={500} className="input" />
          <button type="submit" disabled={busy} className="btn btn-secondary">Move</button>
        </form>
        <form onSubmit={onOutcome} className="space-y-2" aria-label="Change the outcome">
          <label htmlFor="ov-outcome" className="label">Set outcome</label>
          <select id="ov-outcome" required value={outcome} onChange={(e) => setOutcome(e.target.value)} className="input">
            <option value="" disabled>Choose…</option>
            {Object.entries(OUTCOME_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {outcome === "rejected" && <RejectReasonFields id="ov-reject" reasons={reasons} value={rejectReason} onChange={setRejectReason} expectedLpa={expectedLpa} onCost={setCost} />}
          {outcome === "offer_declined" && (
            <>
              <DeclineCategory id="ov-decline-cat" categories={categories} value={category} onChange={setCategory} />
              {category === "cost" && <CostFields id="ov-decline-cost" expectedLpa={expectedLpa} budgetLpa={offeredLpa} against="Offered CTC" onChange={setCost} />}
            </>
          )}
          <label htmlFor="ov-outcome-reason" className="label">Reason</label>
          <input id="ov-outcome-reason" name="reason" required minLength={3} maxLength={500} className="input" />
          <button type="submit" disabled={busy} className="btn btn-secondary">Change outcome</button>
        </form>
      </div>
      <div className="mt-3">{box}</div>
    </details>
  );
}

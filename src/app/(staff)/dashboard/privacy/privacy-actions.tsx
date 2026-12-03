"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { askConfirm } from "@/components/confirm-dialog";
import { DSR_KINDS as KINDS } from "@/lib/options";
import { send } from "@/lib/send";

function usePost() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function post(body: unknown, success: string) {
    setBusy(true);
    setMsg(null);
    const err = await send("/api/privacy", "POST", body);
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


export function NewRequest({ today }: { today: string }) {
  const { busy, post, box } = usePost();
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const ok = await post(
      {
        action: "create",
        kind: f.get("kind"),
        mobile: String(f.get("mobile") ?? "").trim() || null,
        requesterName: String(f.get("who")),
        requesterContact: String(f.get("contact") ?? ""),
        receivedOn: String(f.get("received")),
        notes: String(f.get("notes") ?? ""),
      },
      "Request logged. It must be answered within 90 days.",
    );
    if (ok) form.reset();
  }
  return (
    <form onSubmit={onSubmit} className="card grid gap-4 md:grid-cols-3" aria-label="Log a request">
      <h2 className="text-lg font-semibold md:col-span-3">Log a request</h2>
      <div>
        <label htmlFor="kind" className="label">Kind</label>
        <select id="kind" name="kind" required defaultValue="" className="input">
          <option value="" disabled>Choose…</option>
          {Object.entries(KINDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="who" className="label">Who asked</label>
        <input id="who" name="who" required minLength={2} maxLength={100} className="input" />
      </div>
      <div>
        <label htmlFor="received" className="label">Received on</label>
        <input id="received" name="received" type="date" required max={today} defaultValue={today} className="input" />
      </div>
      <div>
        <label htmlFor="mobile" className="label">Candidate&apos;s mobile (to link their record)</label>
        <input id="mobile" name="mobile" type="tel" inputMode="tel" maxLength={20} className="input" />
      </div>
      <div className="md:col-span-2">
        <label htmlFor="contact" className="label">How to reply (email / phone / address)</label>
        <input id="contact" name="contact" maxLength={200} className="input" />
      </div>
      <div className="md:col-span-3">
        <label htmlFor="notes" className="label">What they asked (optional)</label>
        <textarea id="notes" name="notes" rows={2} maxLength={2000} className="input h-auto py-2" />
      </div>
      <div className="md:col-span-3">
        <button type="submit" disabled={busy} className="btn btn-primary">Log request</button>
      </div>
      <div className="md:col-span-3">{box}</div>
    </form>
  );
}

export function RequestActions({ id, kind, status, resolution, hasCandidate, joined = false }: { id: string; kind: string; status: string; resolution: string | null; hasCandidate: boolean; joined?: boolean }) {
  const { busy, post, box } = usePost();
  return (
    <div className="space-y-2">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void post({ action: "update", id, status: f.get("status"), resolution: String(f.get("resolution") ?? "") }, "Saved.");
        }}
      >
        <label className="sr-only" htmlFor={`st-${id}`}>Status</label>
        <select key={status} id={`st-${id}`} name="status" defaultValue={status} className="input h-10 w-auto">
          <option value="open">Open</option>
          <option value="in_progress">In progress</option>
          <option value="completed">Completed</option>
          <option value="rejected">Rejected</option>
        </select>
        <label className="sr-only" htmlFor={`res-${id}`}>Resolution</label>
        <input key={resolution ?? ""} id={`res-${id}`} name="resolution" defaultValue={resolution ?? ""} maxLength={2000} placeholder="Resolution note" className="input h-10 min-w-48 flex-1" />
        <button type="submit" disabled={busy} className="btn btn-secondary h-10">Save</button>
      </form>
      <div className="flex flex-wrap gap-2">
        {kind === "access" && hasCandidate && (
          <a href={`/api/privacy/${id}/export`} className="btn btn-secondary h-10">Download their data (ZIP)</a>
        )}
        {/* QA-043: a joined employee is not erased here: say so before anyone types ERASE */}
        {kind === "erasure" && hasCandidate && status !== "completed" && joined && (
          <p className="text-sm text-slate-700">This person joined as an employee: their records are handled by HR, not erased here.</p>
        )}
        {kind === "withdraw_consent" && hasCandidate && status !== "completed" && (
          <button
            type="button"
            disabled={busy}
            className="btn btn-secondary h-10"
            onClick={async () => {
              const ok = await askConfirm({
                title: "Withdraw their consent now?",
                message: "They leave the talent pool, bulk lists and call-backs, and the normal deletion dates start from today. The request is marked completed.",
                confirmLabel: "Withdraw consent",
                danger: true,
              });
              if (ok) void post({ action: "withdraw", id }, "Consent withdrawn. The request is marked completed.");
            }}
          >
            Withdraw consent now
          </button>
        )}
        {kind === "erasure" && hasCandidate && status !== "completed" && !joined && (
          <button
            type="button"
            disabled={busy}
            className="btn btn-danger h-10"
            onClick={async () => {
              const ok = await askConfirm({
                title: "Erase this candidate?",
                message: "This permanently deletes the candidate, all visits, scorecards, consents, photos and CV files. It cannot be undone.",
                confirmLabel: "Erase now",
                danger: true,
                typeWord: "ERASE",
              });
              if (ok) void post({ action: "erase", id }, "Erased. The request is marked completed.");
            }}
          >
            Erase now
          </button>
        )}
      </div>
      {box}
    </div>
  );
}

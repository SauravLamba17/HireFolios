"use client";

// QA-101: candidate-facing. While the consent screen is turned to a candidate, every other tab and every reload of this
// browser shows only "please hand the screen back", until HR types their password. Imports no staff-only component
// (src/lib/candidate-facing.test.ts).
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CANDIDATE_SCREEN_FLAG, CandidateSurface } from "@/components/candidate-surface";
import { CANDIDATE_SCREEN_KEY, HANDBACK_PAGE } from "@/lib/hand-back";

/**
 * The consent screen opens (true) or HR has it back (false): the server and every tab of this browser are told. The tabs
 * only after the server has the lock: a tab that opened /hand-back before it would find "not locked" and clear the flag.
 */
export async function setCandidateScreen(on: boolean, stillOn: () => boolean = () => on) {
  if (!on) localStorage.removeItem(CANDIDATE_SCREEN_KEY);
  await fetch("/api/candidate-screen", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: on ? "lock" : "release" }),
    keepalive: true,
  }).catch(() => null);
  if (on && stillOn()) localStorage.setItem(CANDIDATE_SCREEN_KEY, String(Date.now()));
}

/** Staff layout: another tab turned the screen to a candidate (or this page came back from the browser's history). */
export function CandidateScreenGuard() {
  const pathname = usePathname();
  useEffect(() => {
    const check = () => {
      if (localStorage.getItem(CANDIDATE_SCREEN_KEY) && !document.body.dataset[CANDIDATE_SCREEN_FLAG]) window.location.replace(HANDBACK_PAGE);
    };
    const onStorage = (e: StorageEvent) => e.key === CANDIDATE_SCREEN_KEY && e.newValue && check();
    check();
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", check);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", check);
    };
  }, [pathname]);
  return null;
}

/** HR's password, typed on the candidate's screen. */
export function UnlockForm({ onUnlocked, onCancel }: { onUnlocked: () => void; onCancel?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      lang="en"
      aria-label="HR unlock"
      className="mx-auto max-w-sm space-y-3 text-left"
      onSubmit={async (e) => {
        e.preventDefault();
        const box = e.currentTarget.elements.namedItem("password") as HTMLInputElement;
        setBusy(true);
        setError(null);
        try {
          const res = await fetch("/api/candidate-screen", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "unlock", password: box.value }),
          });
          const body = (await res.json().catch(() => null)) as { error?: string; signedOut?: boolean } | null;
          if (res.ok || res.status === 401) localStorage.removeItem(CANDIDATE_SCREEN_KEY);
          if (res.ok) return onUnlocked();
          if (res.status === 401) return window.location.replace("/login"); // too many wrong passwords: signed out
          setError(body?.error ?? "Could not unlock. Try again.");
        } catch {
          setError("Could not reach the server. Check the connection and try again.");
        }
        box.value = "";
        box.focus();
        setBusy(false);
      }}
    >
      <label htmlFor="hr-unlock-password" className="label">
        HR: your password
      </label>
      {/* never filled in by the browser: a saved password would let anyone unlock */}
      <input id="hr-unlock-password" name="password" type="password" autoComplete="new-password" required className="input" autoFocus={Boolean(onCancel)} />
      {error && (
        <p role="alert" className="alert-error">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-3">
        {onCancel && (
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Stay here
          </button>
        )}
        <button type="submit" disabled={busy} className="btn btn-primary">
          {busy ? "Checking…" : "Unlock"}
        </button>
      </div>
    </form>
  );
}

/** /hand-back: nothing but the request to give the screen back, and HR's password. */
export function HandBackScreen({ locked, home }: { locked: boolean; home: string }) {
  useEffect(() => {
    if (locked) return;
    localStorage.removeItem(CANDIDATE_SCREEN_KEY); // nothing to hand back (an old flag of this browser)
    window.location.replace(home);
  }, [locked, home]);
  if (!locked) return null;
  return (
    <CandidateSurface label="Please hand the screen back to HR">
      <section className="card space-y-6 text-center" aria-labelledby="hand-back-h">
        <p className="text-5xl" aria-hidden="true">🙏</p>
        <h1 id="hand-back-h" className="text-2xl font-semibold">
          Please hand the screen back to HR.
        </h1>
        <p lang="hi" className="text-xl">
          कृपया स्क्रीन वापस HR को दे दें।
        </p>
        <UnlockForm onUnlocked={() => window.location.replace(home)} />
        <button
          type="button"
          lang="en"
          className="text-sm text-slate-600 underline"
          onClick={async () => {
            // another staff member takes over this PC (or HR forgot the password): end this sign-in, show nothing
            await fetch("/api/candidate-screen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "sign_out" }) }).catch(() => null);
            localStorage.removeItem(CANDIDATE_SCREEN_KEY);
            window.location.replace("/login");
          }}
        >
          Not you? Sign out
        </button>
      </section>
    </CandidateSurface>
  );
}

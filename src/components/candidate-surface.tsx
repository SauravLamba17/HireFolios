"use client";

// A screen turned towards the candidate (QA-005). Rendered into <body> above everything; every other part of the page
// (staff header, quick-look, menus) is made `inert`, so it can't be clicked, focused or reached with Tab. Staff keyboard
// shortcuts ("/" for the quick-look, Esc) are swallowed while it is open. Staff-only components check
// `useCandidateFacing()` and render nothing inside one. The candidate-facing modules (this file, the consent screen,
// the lobby TV) may not import staff-only components: src/lib/candidate-facing.test.ts enforces it.
import { createContext, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";

const CandidateFacing = createContext(false);
/** True inside a candidate-facing screen: staff-only components must render nothing. */
export const useCandidateFacing = () => useContext(CandidateFacing);

export const CANDIDATE_SCREEN_FLAG = "candidateScreen"; // document.body.dataset flag, read by global shortcuts

export function CandidateSurface({ label, children }: { label: string; children: React.ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const el = document.createElement("div");
    el.dataset.candidateSurface = "";
    document.body.appendChild(el);
    const others = [...document.body.children].filter((c): c is HTMLElement => c !== el && c instanceof HTMLElement && !c.inert);
    others.forEach((c) => (c.inert = true));
    document.body.dataset[CANDIDATE_SCREEN_FLAG] = "1";
    const swallow = (e: KeyboardEvent) => {
      if (e.key === "Escape" || (e.key === "/" && !(e.target as Element | null)?.closest?.("input, textarea, [contenteditable=true]"))) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener("keydown", swallow, true); // capture: runs before the staff shortcuts
    setHost(el);
    return () => {
      window.removeEventListener("keydown", swallow, true);
      others.forEach((c) => (c.inert = false));
      delete document.body.dataset[CANDIDATE_SCREEN_FLAG];
      el.remove();
    };
  }, []);

  // The portal appears one frame after the page put its focus: put it on the candidate's first control now.
  useEffect(() => {
    if (!host) return;
    requestAnimationFrame(() => {
      const root = host.querySelector<HTMLElement>("[role=dialog]");
      if (!root || root.contains(document.activeElement)) return;
      (root.querySelector<HTMLElement>("[data-autofocus]") ?? root.querySelector<HTMLElement>("input, button, select, textarea"))?.focus();
    });
  }, [host]);

  if (!host) return null;
  return createPortal(
    <CandidateFacing.Provider value={true}>
      <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-50 overflow-y-auto bg-slate-50 px-4 py-8" data-step-root>
        <div className="mx-auto max-w-3xl space-y-6">{children}</div>
      </div>
    </CandidateFacing.Provider>,
    host,
  );
}

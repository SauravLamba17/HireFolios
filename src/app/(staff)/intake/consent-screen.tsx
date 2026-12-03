"use client";

// What the candidate sees while the screen is turned to them (QA-005). Candidate-facing: it imports no staff-only
// component (enforced by src/lib/candidate-facing.test.ts) and runs inside <CandidateSurface>.
import { useState } from "react";
import { UnlockForm } from "@/components/hand-back";
import { NOTICE_LANGUAGES, type NoticeLanguage, type NoticeText as RenderedNotice } from "@/lib/notice";

export type ConsentStage = "handover" | "notice" | "refused" | "handback";
export type ConsentState = { language: NoticeLanguage; agreed: boolean; talentPool: boolean; whatsapp: boolean };

export function ConsentScreen({
  stage,
  consent,
  text,
  versionLabel,
  onChange,
  onStage,
  onContinue,
  onCancelCandidate,
}: {
  stage: Exclude<ConsentStage, "handover">;
  consent: ConsentState;
  text: RenderedNotice;
  versionLabel: string;
  onChange: (p: Partial<ConsentState>) => void;
  onStage: (s: ConsentStage) => void;
  onContinue: () => void;
  onCancelCandidate: () => void;
}) {
  const [askBack, setAskBack] = useState(false);
  const hi = consent.language === "hi";

  if (stage === "notice")
    return (
      <section className="card space-y-5" lang={hi ? "hi" : "en"}>
        <form
          className="space-y-5"
          aria-labelledby="notice-h"
          onSubmit={(e) => {
            e.preventDefault();
            if (consent.agreed) onStage("handback");
          }}
        >
          <div className="flex justify-end gap-2" role="group" aria-label="Language / भाषा">
            {NOTICE_LANGUAGES.map((l) => (
              <button
                key={l.value}
                type="button"
                aria-pressed={consent.language === l.value}
                onClick={() => onChange({ language: l.value })}
                className={`h-12 rounded-lg border px-5 text-base font-medium ${
                  consent.language === l.value ? "border-blue-700 bg-blue-700 text-white" : "border-slate-300 bg-white"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
          <h2 id="notice-h" className="text-2xl font-semibold">{text.title}</h2>
          {text.paragraphs.map((p, i) => <p key={i} className="text-xl leading-relaxed text-slate-800">{p}</p>)}
          <div className="space-y-3 pt-2">
            {(
              [
                ["agreed", text.agree, true],
                ["talentPool", text.talentPool, false],
                ["whatsapp", text.whatsapp, false],
              ] as const
            ).map(([key, label, required]) => (
              <label
                key={key}
                className={`flex min-h-14 cursor-pointer items-start gap-4 rounded-lg border p-4 text-lg ${required ? "border-blue-300 bg-blue-50" : "border-slate-200"}`}
              >
                <input
                  type="checkbox"
                  data-autofocus={required || undefined}
                  checked={consent[key]}
                  onChange={(e) => onChange({ [key]: e.target.checked })}
                  className="mt-1 size-7 shrink-0 accent-blue-700"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          {!consent.agreed && <p className="text-slate-600">{text.required}</p>}
          <button type="submit" disabled={!consent.agreed} className="btn btn-primary h-16 w-full text-xl">
            {text.continue}
          </button>
          <button type="button" onClick={() => onStage("refused")} className="btn btn-secondary w-full">
            {hi ? "मैं सहमत नहीं हूँ" : "I do not agree"}
          </button>
          <p className="text-center text-sm text-slate-600">{versionLabel}</p>
        </form>
        <div className="border-t border-slate-200 pt-4 text-center" lang="en">
          {askBack ? (
            // QA-101: only HR's password leaves the candidate's screen before they have answered
            <div role="group" aria-label="Back to HR" className="space-y-3">
              <p className="text-slate-700">HR: go back to the staff screen? The candidate has not agreed yet.</p>
              <UnlockForm onUnlocked={() => onStage("handover")} onCancel={() => setAskBack(false)} />
            </div>
          ) : (
            <button type="button" className="text-sm text-slate-600 underline" onClick={() => setAskBack(true)}>
              Back to HR
            </button>
          )}
        </div>
      </section>
    );

  if (stage === "handback")
    return (
      <section className="card space-y-6 text-center" aria-labelledby="handback-h">
        <p className="text-5xl" aria-hidden="true">🙏</p>
        <h2 id="handback-h" className="text-2xl font-semibold">
          {hi ? "धन्यवाद! कृपया स्क्रीन वापस HR की ओर घुमा दें।" : "Thank you! Please turn the screen back to HR."}
        </h2>
        <button type="button" data-autofocus onClick={onContinue} className="btn btn-primary h-16 w-full text-xl">
          HR: continue to CV
        </button>
        <button type="button" onClick={() => onStage("notice")} className="btn btn-secondary w-full">
          Show the notice again
        </button>
      </section>
    );

  return (
    <section className="card space-y-6 text-center" aria-labelledby="refused-h">
      <h2 id="refused-h" className="text-2xl font-semibold">
        {hi ? "कोई बात नहीं। कृपया स्क्रीन वापस HR की ओर घुमा दें।" : "That's fine. Please turn the screen back to HR."}
      </h2>
      <p className="text-slate-600">HR: without consent the candidate can&apos;t be registered here. Nothing has been saved.</p>
      <button
        type="button"
        onClick={() => {
          onChange({ agreed: false });
          onStage("notice");
        }}
        className="btn btn-secondary h-14 w-full text-lg"
      >
        Show the notice again
      </button>
      <button type="button" onClick={onCancelCandidate} className="btn btn-danger h-14 w-full text-lg">
        Cancel this candidate
      </button>
    </section>
  );
}

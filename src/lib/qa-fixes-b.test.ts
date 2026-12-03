// Phase 6, group B (docs/QA-REVIEW-2026-12.md, Fix log).
import { describe, expect, it } from "vitest";
import { DEFAULT_NOTICE_TEXTS, renderTexts, sameTexts } from "./notice";

describe("QA-007: notice text frozen at publishing", () => {
  const contact = { name: "Ritu", email: "dpo@acme.test", phone: null };
  const v180 = { company: "Acme", photoDays: 180, dataDays: 365, poolMonths: 24 };
  const frozen = renderTexts(DEFAULT_NOTICE_TEXTS, v180, contact);

  it("fills every placeholder in both languages", () => {
    for (const lang of ["en", "hi"] as const) {
      const all = JSON.stringify(frozen[lang]);
      expect(all).not.toMatch(/\{(company|photoDays|dataDays|contact)\}/);
      expect(all).toContain("180");
    }
  });

  it("a retention change is detected, a jsonb round trip (key order) is not", () => {
    const roundTrip = JSON.parse(JSON.stringify({ hi: frozen.hi, en: frozen.en }));
    expect(sameTexts(frozen, roundTrip)).toBe(true);
    expect(sameTexts(frozen, renderTexts(DEFAULT_NOTICE_TEXTS, { ...v180, photoDays: 150 }, contact))).toBe(false);
    expect(sameTexts(frozen, renderTexts(DEFAULT_NOTICE_TEXTS, { ...v180, company: "Acme Ltd" }, contact))).toBe(false);
    expect(sameTexts(frozen, renderTexts(DEFAULT_NOTICE_TEXTS, { ...v180, poolMonths: 12 }, contact))).toBe(false);
  });

  it("the frozen text never changes when values change later (it is data, not a template)", () => {
    const again = renderTexts(frozen, { company: "Other", photoDays: 1, dataDays: 2, poolMonths: 3 }, { name: null, email: null, phone: null });
    expect(sameTexts(again, frozen)).toBe(true);
  });
});

describe("QA-039: corrections", () => {
  it("withValues keeps a record's retired values valid, new choices still come from active items", async () => {
    const { withValues } = await import("./lists");
    const { makeCorrection } = await import("./intake");
    const item = (label: string, active = true, days: number | null = null) => ({ id: label, label, days, active, sample: false, code: null, kind: null });
    const empty = { certification: [], coding_specialty: [], ehr_software: [], language: [], reject_category: [], rediscovery_tag: [] };
    const lists = { ...empty, education: [item("BA"), item("Diploma", false)], source: [item("Walk-in")], notice_period: [item("Immediate", true, 0), item("45 days", false, 45)] };
    const kept = withValues(lists, { education: ["Diploma"], notice_period: [45], source: [null] });
    const schema = makeCorrection(kept);
    expect(schema.safeParse({ education: "Diploma", noticeDays: 45 }).success).toBe(true);
    expect(schema.safeParse({ education: "PhD" }).success).toBe(false);
    expect(makeCorrection(lists).safeParse({ education: "Diploma" }).success).toBe(false);
    expect(schema.safeParse({ city: "Noida" }).data).toEqual({ city: "Noida" }); // only what is sent
  });
});

describe("QA-006 / QA-008: draft starting text", () => {
  it("while the sample is in use a draft starts from today's starting text; otherwise from the version in use, with the contact sentence", async () => {
    const { draftBase, DEFAULT_NOTICE_TEXTS, NOTICE_TEXTS_2026_11_10, sameTexts } = await import("./notice");
    expect(sameTexts(draftBase({ texts: NOTICE_TEXTS_2026_11_10, sample: true }), DEFAULT_NOTICE_TEXTS)).toBe(true);
    const own = draftBase({ texts: NOTICE_TEXTS_2026_11_10, sample: false });
    expect(own.en.paragraphs.at(-1)).toContain("{contact}");
    expect(own.en.paragraphs[0]).toBe(NOTICE_TEXTS_2026_11_10.en.paragraphs[0]);
    // an English-only edit is seen as English-only, whatever the key order of the stored draft
    const edited = JSON.parse(JSON.stringify({ hi: own.hi, en: { ...own.en, title: "Changed" } }));
    expect(sameTexts({ ...own, en: edited.en }, own)).toBe(false);
    expect(sameTexts({ ...own, hi: edited.hi }, own)).toBe(true);
  });
});

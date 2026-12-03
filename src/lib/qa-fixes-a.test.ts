// Phase 6, Group A of the QA review (docs/QA-REVIEW-2026-12.md): rules that must not come back.
import { describe, expect, it } from "vitest";
import { BaseDetails, cvBytesMatch } from "@/lib/intake";
import { dayTotals } from "@/lib/reports";
import { primaryFirst } from "@/lib/rediscovery/summary";
import { SettingsPatch } from "@/lib/rediscovery/settings";

const visit = (id: string, day: string, minute: number, outcome: string, offerStatus: string | null = null) => ({
  id,
  day,
  createdAt: new Date(`${day}T10:${String(minute).padStart(2, "0")}:00Z`),
  outcome,
  offerStatus,
});

describe("QA-003 primaryFirst: a duplicate no-show never hides a Selected visit", () => {
  it("Selected D-013 beats a later no-show D-025 on the same day", () => {
    const v = [visit("D-013", "2026-12-02", 23, "selected"), visit("D-025", "2026-12-02", 30, "no_show")];
    expect(primaryFirst(v)[0].id).toBe("D-013");
  });
  it("Selected beats a later visit on another day too (offer still pending)", () => {
    expect(primaryFirst([visit("old", "2026-11-01", 1, "selected", "offered"), visit("new", "2026-12-02", 1, "no_show")])[0].id).toBe("old");
  });
  it("a declined offer is not 'open': the latest visit wins", () => {
    expect(primaryFirst([visit("old", "2026-11-01", 1, "selected", "declined"), visit("new", "2026-12-02", 1, "in_progress")])[0].id).toBe("new");
  });
  it("same day: a real visit beats a no-show / walk-away; otherwise latest day first", () => {
    expect(primaryFirst([visit("a", "2026-12-02", 1, "rejected"), visit("b", "2026-12-02", 5, "withdrawn")])[0].id).toBe("a");
    expect(primaryFirst([visit("a", "2026-11-02", 1, "rejected"), visit("b", "2026-12-02", 5, "no_show")])[0].id).toBe("b");
  });
});

describe("QA-004 names", () => {
  it("collapses inner spaces", () => {
    const r = BaseDetails.shape.fullName.safeParse("  Rahul   Kumar  ");
    expect(r.success && r.data).toBe("Rahul Kumar");
  });
});

describe("QA-012 under 18", () => {
  it("says plainly that the candidate can't be registered", () => {
    const r = BaseDetails.shape.dateOfBirth.safeParse("2015-01-01");
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toMatch(/Under 18: this candidate can't be registered/);
  });
});

describe("QA-011 CV bytes", () => {
  const bytes = (s: string | number[]) => (typeof s === "string" ? new TextEncoder().encode(s) : new Uint8Array(s));
  it("a text file named .pdf is refused, a real PDF / docx / JPEG / PNG passes", () => {
    expect(cvBytesMatch("pdf", bytes("this is not a pdf"))).toBe(false);
    expect(cvBytesMatch("pdf", bytes("%PDF-1.4 ..."))).toBe(true);
    expect(cvBytesMatch("docx", bytes([0x50, 0x4b, 0x03, 0x04, 0, 0]))).toBe(true);
    expect(cvBytesMatch("image", bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(cvBytesMatch("image", bytes([0x89, 0x50, 0x4e, 0x47]))).toBe(true);
    expect(cvBytesMatch("image", bytes("GIF89a"))).toBe(false);
  });
});

describe("QA-020 dayTotals: board, day Excel and Reports agree", () => {
  it("counts the reviewer's day: 3 passed every round, buckets add up to the walk-ins", () => {
    const outcomes = ["selected", "joined", "offer_declined", ...Array(9).fill("rejected"), "on_hold", "no_show", "withdrawn", ...Array(11).fill("in_progress")];
    const d = dayTotals(outcomes);
    expect(d.walkIns).toBe(26);
    expect(d.selected).toBe(3);
    expect(d.buckets.selected).toBe(1);
    expect(d.buckets.joined).toBe(1);
    expect(d.buckets.offer_declined).toBe(1);
    expect(d.addsUp).toBe(true);
  });
});

describe("QA-033 ranking weights", () => {
  it("refuses all six weights at 0", () => {
    const zero = Object.fromEntries(["budget", "score", "skills", "shift", "improvement", "recency"].map((k) => [`rank_weight_${k}`, 0]));
    const r = SettingsPatch.safeParse(zero);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toMatch(/at least one ranking weight/i);
    expect(SettingsPatch.safeParse({ ...zero, rank_weight_score: 1 }).success).toBe(true);
  });
});

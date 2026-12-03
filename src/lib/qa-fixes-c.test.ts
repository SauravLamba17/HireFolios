// Phase 6, group C (docs/QA-REVIEW-2026-12.md, Fix log).
import { describe, expect, it } from "vitest";
import { canMarkJoined } from "./flow";
import { DSR_KINDS } from "./options";

describe("QA-041: audit details in words", () => {
  it("meta as key: value, records linked where they can be opened", async () => {
    const { entityLink, metaText } = await import("./audit-query");
    expect(metaText({ fields: "education,source", dsrRequestId: "x1" })).toBe("fields: education,source · dsrRequestId: x1");
    expect(metaText(null)).toBe("");
    expect(entityLink("candidate", "abc")).toBe("/dashboard/candidates/abc");
    expect(entityLink("user", "u1")).toBe("/dashboard/users");
    expect(entityLink("drive", "d1")).toBeNull();
  });
});

describe("QA-043 / QA-029", () => {
  it("privacy request kinds include withdrawal, with readable labels", () => {
    expect(DSR_KINDS.withdraw_consent).toBe("Withdrawal of consent");
    expect(Object.values(DSR_KINDS).every((l) => /^[A-Z]/.test(l))).toBe(true);
  });
  it("joined needs an accepted offer", () => {
    expect(canMarkJoined("selected", "accepted")).toBe(true);
    expect(canMarkJoined("selected", "offered")).toBe(false);
  });
});

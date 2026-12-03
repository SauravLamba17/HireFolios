// QA-005 guard: screens the candidate (or the lobby) looks at may never pull in staff-only UI or HR-only data.
// Walks every import (relative and "@/") from the candidate-facing entry files and fails on a forbidden module.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(__dirname, "..");
const ENTRIES = [
  "components/candidate-surface.tsx",
  "app/(staff)/intake/consent-screen.tsx",
  "components/hand-back.tsx", // QA-101
  "app/hand-back/page.tsx",
  ...listDir("app/tv"),
];
// Staff-only components and HR-only data modules.
const FORBIDDEN = [
  /^components\/(header|quick-look|nav-menu|nav-links|user-menu|contact|person-contact|rediscovery|rediscovery-tabs|reject-fields|status-card|sign-out-button)\.tsx$/,
  /^app\/\(staff\)\/dashboard\//,
];

function listDir(rel: string): string[] {
  return readdirSync(join(SRC, rel)).flatMap((f) => {
    const p = join(rel, f);
    return statSync(join(SRC, p)).isDirectory() ? listDir(p) : /\.tsx?$/.test(f) ? [p.replace(/\\/g, "/")] : [];
  });
}

function resolveImport(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? join(SRC, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(join(SRC, from)), spec) : null;
  if (!base) return null; // a package
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")])
    if (existsSync(c) && statSync(c).isFile()) return relative(SRC, c).replace(/\\/g, "/");
  return null;
}

function reachable(entry: string) {
  const seen = new Map<string, string>(); // file -> who imported it
  const todo = [entry];
  seen.set(entry, "(entry)");
  while (todo.length) {
    const f = todo.pop()!;
    const code = readFileSync(join(SRC, f), "utf8");
    for (const m of code.matchAll(/(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)) {
      const r = resolveImport(f, m[1] ?? m[2]);
      if (r && !seen.has(r)) {
        seen.set(r, f);
        todo.push(r);
      }
    }
  }
  return seen;
}

describe("candidate-facing screens", () => {
  it("has entry files to check", () => {
    expect(ENTRIES.length).toBeGreaterThanOrEqual(3);
  });
  for (const entry of ENTRIES) {
    it(`${entry} never imports staff-only UI or HR-only data`, () => {
      const bad = [...reachable(entry)].filter(([f]) => FORBIDDEN.some((re) => re.test(f))).map(([f, by]) => `${f} (imported by ${by})`);
      expect(bad).toEqual([]);
    });
  }
});

/**
 * Slice C regression guard — Store A (`planner_items`) and the B→A
 * `mirrorPlannedDayToLive` bridge are fully decommissioned. Any file
 * under `src/` that re-introduces a read OR write against `planner_items`,
 * or imports `mirrorPlannedDayToLive`, will fail this guard. The only
 * remaining acceptable mention is in comments / audit-event entity_table
 * string labels (e.g. `entity_table: "planner_items"` in audit_events).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const ROOT = new URL("../..", import.meta.url).pathname; // → src/

const FORBIDDEN_FILES = [
  "server/adminLiveMutations.server.ts",
  "server/adminLiveMutations.functions.ts",
  "lib/sync/dualWriteMirror.ts",
  "lib/sync/dualWriteMirror.test.ts",
];

const FORBIDDEN_IMPORT_RE =
  /adminLiveMutations|dualWriteMirror|\bliveReorderFn\b|\bliveAddItemFn\b|\bliveRemoveItemFn\b|\bliveCompleteItemFn\b|\bliveToggleLockFn\b|\bliveMergeQueueFn\b|\bliveUndoCompletionFn\b|\blivePatchItemFn\b|buildMirrorPayload|isMirrorReplay/;

// Catches both `.from("planner_items")` and `.from('planner_items')`,
// plus any backtick `.from(\`planner_items\`)` variant.
const STORE_A_FROM_RE = /\.from\(\s*["'`]planner_items["'`]\s*\)/g;
const MIRROR_SYMBOL_RE = /\bmirrorPlannedDayToLive\b/;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const s = statSync(full);
    if (s.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

describe("Slice C — Store A + mirror decommission", () => {
  it("removes the legacy Store-A mutation + mirror files", () => {
    for (const rel of FORBIDDEN_FILES) {
      expect(existsSync(join(ROOT, rel)), `${rel} must be deleted`).toBe(false);
    }
  });

  it("has no references to the legacy mutation surface in src/", () => {
    const offenders: string[] = [];
    for (const file of walk(ROOT)) {
      if (file.endsWith("legacyMutationDecommission.test.ts")) continue;
      const body = readFileSync(file, "utf8");
      if (FORBIDDEN_IMPORT_RE.test(body)) offenders.push(file.replace(ROOT, "src/"));
    }
    expect(offenders, `legacy symbols still imported in:\n${offenders.join("\n")}`).toEqual([]);
  });

  it("no file in src/ reads or writes planner_items (Store A is fully dead)", () => {
    const offenders: Array<{ file: string; line: number }> = [];
    for (const file of walk(ROOT)) {
      if (file.endsWith("legacyMutationDecommission.test.ts")) continue;
      const rel = file.replace(ROOT, "");
      const body = readFileSync(file, "utf8");
      STORE_A_FROM_RE.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = STORE_A_FROM_RE.exec(body)) !== null) {
        const lineNumber = body.slice(0, m.index).split("\n").length;
        offenders.push({ file: rel, line: lineNumber });
      }
    }
    expect(
      offenders,
      `Store A (.from("planner_items")) is decommissioned. Offenders:\n${offenders
        .map((o) => `  ${o.file}:${o.line}`)
        .join("\n")}\nMigrate to planned_day_items via src/server/plannedDay.server.ts helpers.`,
    ).toEqual([]);
  });

  it("no file in src/ references mirrorPlannedDayToLive in code", () => {
    const offenders: Array<{ file: string; line: number }> = [];
    for (const file of walk(ROOT)) {
      if (file.endsWith(".test.ts") || file.endsWith(".test.tsx")) continue;
      if (file.endsWith("legacyMutationDecommission.test.ts")) continue;
      const rel = file.replace(ROOT, "");
      const body = readFileSync(file, "utf8");
      const lines = body.split("\n");
      lines.forEach((line, idx) => {
        const stripped = line.trim();
        // Allow comment-only mentions (// or * inside JSDoc).
        if (stripped.startsWith("//") || stripped.startsWith("*")) return;
        if (MIRROR_SYMBOL_RE.test(line)) {
          offenders.push({ file: rel, line: idx + 1 });
        }
      });
    }
    expect(
      offenders,
      `mirrorPlannedDayToLive must be removed from code (comments OK). Offenders:\n${offenders
        .map((o) => `  ${o.file}:${o.line}`)
        .join("\n")}`,
    ).toEqual([]);
  });
});

/**
 * v4 (Slice B) — `PlannerItemRow` is the legacy Store-A row shape and is
 * fully deleted; the guard remains to prevent resurrection.
 */
const PLANNER_ITEM_ROW_RE = /\bPlannerItemRow\b/;

describe("v4 Slice B — PlannerItemRow stays dead", () => {
  it("PlannerItemRow type is fully deleted from src/", () => {
    const offenders: string[] = [];
    for (const file of walk(ROOT)) {
      if (file.endsWith(".test.ts") || file.endsWith(".test.tsx")) continue;
      const rel = file.replace(ROOT, "");
      const body = readFileSync(file, "utf8");
      if (PLANNER_ITEM_ROW_RE.test(body)) offenders.push(rel);
    }
    expect(
      offenders,
      `PlannerItemRow leaked (must be deleted everywhere):\n${offenders.join("\n")}\nUse PlannedDayItemRow from src/server/plannedDay.server.ts.`,
    ).toEqual([]);
  });
});

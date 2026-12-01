import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * SaaS guard: no translated string may hardcode the founder's child name.
 * The brand name "Elija OS" is a different concept and MUST survive.
 *
 * `demo.json` is exempt: the public sandbox tenant literally is Elija and its
 * marketing copy names him on purpose. `landing.json` is exempt too: it tells
 * the founder's own story ("Vater von Elija"); a token there resolved to the
 * signed-in family's child and printed the wrong name.
 */
const ROOT = join(process.cwd(), "src/i18n/resources");
const EXEMPT = new Set(["demo.json", "landing.json"]);

function stringValues(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") out.push(node);
  else if (Array.isArray(node)) node.forEach((v) => stringValues(v, out));
  else if (node && typeof node === "object")
    Object.values(node as Record<string, unknown>).forEach((v) => stringValues(v, out));
  return out;
}

function bundles() {
  const files: Array<{ path: string; values: string[] }> = [];
  for (const locale of readdirSync(ROOT)) {
    for (const file of readdirSync(join(ROOT, locale))) {
      const path = join(ROOT, locale, file);
      files.push({
        path: `${locale}/${file}`,
        values: stringValues(JSON.parse(readFileSync(path, "utf8"))),
        ...(EXEMPT.has(file) ? { exempt: true } : {}),
      } as { path: string; values: string[] });
      if (EXEMPT.has(file)) files.pop();
    }
  }
  return files;
}

describe("i18n child-name tokens", () => {
  it("never hardcodes the child name outside the brand", () => {
    for (const { path, values } of bundles()) {
      for (const value of values) {
        const withoutBrand = value
          .replaceAll("Elija OS", "")
          .replaceAll("ElijaOS", "")
          .replaceAll("Elija-OS", "");
        expect(/\bElijas?('s)?\b/.test(withoutBrand), `${path}: ${value}`).toBe(false);
      }
    }
  });

  it("never mentions the brother metaphor", () => {
    for (const { path, values } of bundles()) {
      for (const value of values) {
        expect(/B(är|ear)[- ]?(Bruder|Brother)/i.test(value), `${path}: ${value}`).toBe(false);
      }
    }
  });

  it("keeps the brand name intact", () => {
    const nav = readFileSync(join(ROOT, "en/nav.json"), "utf8");
    expect(nav).toContain("Elija OS");
  });
});

import { describe, expect, it } from "vitest";

import { buildPseudonymMap, findUnprotectedNameCandidates, maskContactData, pseudonymize, pseudonymizeDeep, restore, restoreDeep } from "./aiPseudonymize";

const map = buildPseudonymMap({ childNames: ["Ari Muster"], personNames: ["Petra Beispiel", "Mama"] });

describe("aiPseudonymize", () => {
  it("replaces child name, surname and inflections", () => {
    expect(pseudonymize("Ari hat gut geschlafen", map)).toBe("{{child}} hat gut geschlafen");
    expect(pseudonymize("Aris Tag war lang", map)).toBe("{{child}}s Tag war lang");
    expect(pseudonymize("Ari's day", map)).toBe("{{child}}'s day");
    expect(pseudonymize("ARI MUSTER und ari", map)).toBe("{{child}} und {{child}}");
    expect(pseudonymize("Familie Muster", map)).toBe("Familie {{child}}");
  });

  it("does not touch words that merely contain the name", () => {
    expect(pseudonymize("Urlaub in Arizona, Safari", map)).toBe("Urlaub in Arizona, Safari");
  });

  it("maps other people and keeps generic roles", () => {
    expect(pseudonymize("Mama ruft Petra an", map)).toBe("Mama ruft {{person_1}} an");
  });

  it("masks phone, email and addresses but keeps dates and times", () => {
    const t = "Tel 0173 1234567, mail a.b@x.de, Hauptstraße 5, 10115 Berlin, am 2026-09-24 um 08:30";
    const out = maskContactData(t);
    expect(out).toContain("[NUMMER]");
    expect(out).toContain("[EMAIL]");
    expect(out).toContain("[ORT]");
    expect(out).not.toContain("0173");
    expect(out).not.toContain("Hauptstraße");
    expect(out).toContain("2026-09-24");
    expect(out).toContain("08:30");
  });

  it("round-trips back to the real first name", () => {
    expect(restore("{{child}} braucht eine Pause, sag {{person_1}} Bescheid", map)).toBe(
      "Ari braucht eine Pause, sag Petra Bescheid",
    );
    expect(restore("{{ CHILD }}", map)).toBe("Ari");
    expect(restore("{{unknown}}", map)).toBe("{{unknown}}");
  });

  it("walks chat payloads and tool arguments, skipping images and schemas", () => {
    const img = "data:image/png;base64,QXJp";
    const body = {
      model: "x",
      messages: [
        { role: "user", content: [{ type: "text", text: "Ari ist müde" }, { type: "image_url", image_url: { url: img } }] },
      ],
      tools: [{ type: "function", function: { name: "f", parameters: { properties: { Ari: {} } } } }],
    };
    const out = pseudonymizeDeep(body, map);
    expect(JSON.stringify(out)).not.toMatch(/Ari ist/);
    expect(out.messages[0].content[1]).toEqual(body.messages[0].content[1]);
    expect(out.tools[0].function.parameters).toEqual(body.tools[0].function.parameters);
    const back = restoreDeep({ choices: [{ message: { content: "{{child}} ok", tool_calls: [{ function: { arguments: '{"n":"{{child}}"}' } }] } }] }, map);
    expect(back.choices[0].message.content).toBe("Ari ok");
    expect(back.choices[0].message.tool_calls[0].function.arguments).toBe('{"n":"Ari"}');
  });

  it("masks document identifiers but keeps appointment dates", () => {
    const t = "geb. 12.03.2019, Pat.-Nr.: 4711-AB, KVNR A123456789, IBAN DE89 3704 0044 0532 0130 00, Termin am 14.10.2026";
    const out = maskContactData(t);
    expect(out).toContain("geb. [DATUM_GEBURT]");
    expect(out).toContain("[ID]");
    expect(out).toContain("[KONTO]");
    expect(out).not.toContain("12.03.2019");
    expect(out).not.toContain("A123456789");
    expect(out).toContain("14.10.2026");
  });

  it("works with no names (regex only)", () => {
    const empty = buildPseudonymMap({});
    expect(pseudonymize("Ruf 0176 9876543 an", empty)).toBe("Ruf [NUMMER] an");
  });

  it("protects family terms as whole phrases", () => {
    const m = buildPseudonymMap({ childNames: ["Ari"], protectedTerms: ["Ari-Maus", "Schule am Park"] });
    expect(pseudonymize("Die Ari-Maus geht in die Schule am Park", m)).toBe("Die {{term_1}} geht in die {{term_2}}");
    expect(pseudonymize("Park und Schule", m)).toBe("Park und Schule");
  });

  it("finds unprotected name candidates in a directive", () => {
    const m = buildPseudonymMap({ childNames: ["Ari"] });
    const found = findUnprotectedNameCandidates("Du hilfst Ari. Er geht zu Frau Kowalski und liebt Bibi. Wenn Ari müde ist, Pause.", m);
    expect(found).toEqual(expect.arrayContaining(["Kowalski", "Bibi"]));
    expect(found).not.toContain("Ari");
    expect(found).not.toContain("Pause");
  });
});

import { countShieldReplacements as __count, buildPseudonymMap as __build, pseudonymize as __ps } from "./aiPseudonymize";
describe("countShieldReplacements", () => {
  it("counts only newly added placeholders", () => {
    const map = __build({ childNames: ["Ari"] });
    const before = "Ari ruft 0173 1234567 an, {{child}} war schon da";
    const after = __ps(before, map);
    expect(__count(before, after)).toEqual({ names: 1, contacts: 1 });
  });
  it("is zero for untouched text", () => {
    expect(__count("Hallo", "Hallo")).toEqual({ names: 0, contacts: 0 });
  });
});

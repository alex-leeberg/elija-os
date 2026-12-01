import { describe, expect, it } from "vitest";

import {
  buildSentence,
  buildTapUtterances,
  labelClipPlan,
  relationFor,
  speakerFor,
  utterance,
} from "./utterance";

describe("buildSentence", () => {
  it("renders the PO's canonical German lines", () => {
    expect(buildSentence("done", "Garten", "de")).toBe("Garten ist fertig.");
    expect(buildSentence("now", "Auto fahren", "de")).toBe("Jetzt Auto fahren.");
    expect(buildSentence("next", "Auto fahren", "de")).toBe("Danach Auto fahren.");
    expect(buildSentence("later", "Buch lesen", "de")).toBe("Später Buch lesen.");
    expect(buildSentence("refuse", "Auto fahren", "de")).toBe("Ich möchte nicht Auto fahren.");
    expect(buildSentence("pause", "Auto fahren", "de")).toBe("Ich brauche eine Pause bei Auto fahren.");
    expect(buildSentence("continue", "Auto fahren", "de")).toBe("Ich mache mit Auto fahren weiter.");
    expect(buildSentence("help", "Auto fahren", "de")).toBe("Ich brauche Hilfe bei Auto fahren.");
    expect(buildSentence("delay", "Auto fahren", "de")).toBe("Ich möchte Auto fahren später machen.");
    expect(buildSentence("want", "Matschepfütze springen", "de")).toBe(
      "Ich möchte Matschepfütze springen.",
    );
  });

  it("warns two minutes before a transition", () => {
    expect(buildSentence("soonWarning", "Garten", "de")).toBe("Noch zwei Minuten Garten.");
    expect(buildSentence("soonWarning", "Garden", "en")).toBe("Two more minutes Garden.");
  });

  it("renders English", () => {
    expect(buildSentence("done", "Garden", "en")).toBe("Garden is done.");
    expect(buildSentence("refuse", "car ride", "en")).toBe("I don't want car ride.");
    expect(buildSentence("pause", "car ride", "en")).toBe("I need a break from car ride.");
  });

  it("strips trailing punctuation and collapses whitespace in labels", () => {
    expect(buildSentence("now", "  Auto   fahren!  ", "de")).toBe("Jetzt Auto fahren.");
  });

  it("returns null when a labelled kind has no usable label", () => {
    expect(buildSentence("now", "   ", "de")).toBeNull();
    expect(buildSentence("done", null, "de")).toBeNull();
  });

  it("renders label-free lines without a label", () => {
    expect(buildSentence("dayDone", null, "de")).toBe("Alles fertig. Gut gemacht.");
    expect(buildSentence("nightStill", null, "en")).toBe("It is still sleeping time.");
  });
});

describe("speakerFor", () => {
  it("routes the child's wishes to the child voice, everything else to the bear", () => {
    expect(speakerFor("refuse")).toBe("child");
    expect(speakerFor("pause")).toBe("child");
    expect(speakerFor("continue")).toBe("child");
    expect(speakerFor("help")).toBe("child");
    expect(speakerFor("delay")).toBe("child");
    expect(speakerFor("want")).toBe("child");
    expect(speakerFor("now")).toBe("bear");
    expect(speakerFor("done")).toBe("bear");
  });
});

describe("relationFor", () => {
  it("classifies the tapped position", () => {
    expect(relationFor(0, 0)).toBe("now");
    expect(relationFor(2, 1)).toBe("now");
    expect(relationFor(0, 1)).toBe("next");
    expect(relationFor(0, 3)).toBe("later");
  });
});

describe("buildTapUtterances", () => {
  it("repeats the active card on its own", () => {
    const out = buildTapUtterances({ activeLabel: "Auto fahren", relation: "now" }, "de");
    expect(out.map((u) => u.text)).toEqual(["Jetzt Auto fahren."]);
  });

  it("anchors in the present, then names the tapped card", () => {
    expect(
      buildTapUtterances(
        { activeLabel: "Garten", targetLabel: "Auto fahren", relation: "next" },
        "de",
      ).map((u) => u.text),
    ).toEqual(["Jetzt Garten.", "Danach Auto fahren."]);

    expect(
      buildTapUtterances(
        { activeLabel: "Garten", targetLabel: "Buch lesen", relation: "later" },
        "de",
      ).map((u) => u.text),
    ).toEqual(["Jetzt Garten.", "Später Buch lesen."]);
  });

  it("drops the follow-up when the tapped label is missing", () => {
    const out = buildTapUtterances({ activeLabel: "Garten", relation: "later" }, "de");
    expect(out).toHaveLength(1);
  });
});

describe("utterance", () => {
  it("returns an empty list instead of an unusable line", () => {
    expect(utterance("want", "", "de")).toEqual([]);
    expect(utterance("want", "Schaukeln", "de")).toHaveLength(1);
  });
});

describe("labelClipPlan", () => {
  it("plans every labelled line with the right speaker", () => {
    const plan = labelClipPlan("Garten", "de");
    expect(plan).toHaveLength(11);
    expect(plan.filter((p) => p.speaker === "child").map((p) => p.kind).sort()).toEqual([
      "continue",
      "delay",
      "help",
      "pause",
      "refuse",
      "want",
    ]);
    expect(new Set(plan.map((p) => p.text)).size).toBe(11);
  });
});

describe("log answers", () => {
  it("speaks a food answer and its withdrawal in both languages", () => {
    expect(buildSentence("ate", "Pizza", "de")).toBe("Ich habe Pizza gegessen.");
    expect(buildSentence("notAte", "Pizza", "de")).toBe("Ich habe nicht Pizza gegessen.");
    expect(buildSentence("drank", "Wasser", "de")).toBe("Ich habe Wasser getrunken.");
    expect(buildSentence("drank", "water", "en")).toBe("I drank water.");
    expect(buildSentence("ate", "pizza", "en")).toBe("I ate pizza.");
    expect(buildSentence("tookMedicine", "Ritalin", "de")).toBe("Ich habe Ritalin genommen.");
    expect(buildSentence("notTookMedicine", "Ritalin", "de")).toBe("Ich habe Ritalin nicht genommen.");
  });

  it("uses the child's own voice for log answers", () => {
    expect(speakerFor("ate")).toBe("child");
    expect(speakerFor("notAte")).toBe("child");
    expect(speakerFor("tookMedicine")).toBe("child");
    expect(speakerFor("notTookMedicine")).toBe("child");
  });

  it("speaks the optional questions in the bear voice", () => {
    expect(buildSentence("askFood", null, "de")).toBe("Was hast du gegessen?");
    expect(buildSentence("askSleep", null, "en")).toBe("How did you sleep?");
    expect(speakerFor("askFood")).toBe("bear");
  });

  it("keeps log answers out of the per-activity clip pack", () => {
    expect(labelClipPlan("Garten", "de").map((line) => line.kind)).not.toContain("ate");
  });
});

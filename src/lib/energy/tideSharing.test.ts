import { describe, expect, it } from "vitest";

// @vitest-environment happy-dom
import { normalizeTideArticleText, tideArticleText, tideShareUrl } from "./tideSharing";

describe("Tide article sharing", () => {
  it("uses canonical public German and English links", () => {
    expect(tideShareUrl("de")).toBe("https://elija.life/energie");
    expect(tideShareUrl("en")).toBe("https://elija.life/energie?lang=en");
  });

  it("keeps article order while cleaning copyable paragraphs", () => {
    const source = "Das Gezeiten-Modell  \n\n\n  Energie kommt in Wellen.\n\tNachhall bleibt sichtbar.  \n\n Trampolin";
    expect(normalizeTideArticleText(source)).toBe(
      "Das Gezeiten-Modell\n\nEnergie kommt in Wellen.\nNachhall bleibt sichtbar.\n\nTrampolin",
    );
  });

  it("keeps article sections in order but removes controls", () => {
    const article = document.createElement("article");
    article.innerHTML = `
      <h1>Das Gezeiten-Modell</h1>
      <section><h2>Ein System, zwei Zeithorizonte</h2></section>
      <section><h2>Zwei Fragen, ein Ergebnis</h2></section>
      <a data-tide-copy-exclude>Elija OS in der Demo ansehen</a>
      <button data-tide-copy-exclude>Schließen</button>
    `;
    const text = tideArticleText(article);
    expect(text).toContain("Das Gezeiten-Modell");
    expect(text.indexOf("Ein System, zwei Zeithorizonte")).toBeLessThan(text.indexOf("Zwei Fragen, ein Ergebnis"));
    expect(text).not.toContain("Demo ansehen");
    expect(text).not.toContain("Schließen");
  });
});
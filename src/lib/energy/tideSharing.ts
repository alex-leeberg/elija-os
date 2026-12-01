export type TideLocale = "de" | "en";

import { PUBLIC_SITE } from "@/lib/publicMetadata";

export function tideShareUrl(locale: TideLocale) {
  return `${PUBLIC_SITE}/energie${locale === "en" ? "?lang=en" : ""}`;
}

export function normalizeTideArticleText(value: string) {
  return value
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[\t ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function tideArticleText(article: HTMLElement) {
  const copy = article.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("[data-tide-copy-exclude]").forEach((node) => node.remove());
  return normalizeTideArticleText(copy.innerText);
}
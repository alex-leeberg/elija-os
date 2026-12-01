import { ServiceLetter } from "./service-letter";
import type { TemplateEntry } from "./registry";

export const template = {
  component: ServiceLetter,
  subject: (data) => data.subject || (data.locale === "en" ? "Your request to Elija OS" : "Ihre Anfrage an Elija OS"),
  displayName: "Service-Antwort",
  previewData: { locale: "de", subject: "Re: Deine Anfrage", body: "Danke für deine Nachricht. Ich helfe dir gerne weiter." },
} satisfies TemplateEntry;
import * as React from "react";
import { ServiceLetter, type ServiceLetterProps } from "./service-letter";
import type { TemplateEntry } from "./registry";

const ContactReceived = ({ locale = "de", contactEmail = "hi@elija.life" }: ServiceLetterProps) => {
  const lines = locale === "en" ? [
    "Thanks for writing — your message is in my personal inbox, not a ticket system.",
    "I reply myself, usually within one working day. Nothing else needed from you.",
    `Want to add something? Just reply to this mail or write to ${contactEmail}.`,
  ] : [
    "Danke für deine Nachricht — sie liegt jetzt direkt in meinem Postfach, nicht in einem Ticketsystem.",
    "Ich antworte dir persönlich, in der Regel innerhalb eines Werktags. Du musst nichts weiter tun.",
    `Falls du etwas ergänzen willst: einfach auf diese Mail antworten oder an ${contactEmail} schreiben.`,
  ];
  return <ServiceLetter body={lines.join("\n\n")} locale={locale} contactEmail={contactEmail} />;
};

export const template = {
  component: ContactReceived,
  subject: (data) => data.locale === "en" ? "Your message reached me" : "Deine Nachricht ist bei mir angekommen",
  displayName: "Kontakt-Eingangsbestätigung",
  previewData: { locale: "de" },
} satisfies TemplateEntry;
/**
 * Static, per-locale SEO copy for the public surface.
 *
 * `head()` runs during SSR before react-i18next boots, so metadata cannot go
 * through `t()`. It lives here instead, keyed by the locale negotiated in the
 * route loader, so an English visitor gets English metadata.
 */
import type { PublicLocale } from "@elija-os/core/surface/requestLocale";
import type { LegalPageSlug } from "@elija-os/core/legal/legalRoutes";
import {
  isInfoPageSlug,
  type InfoPageSlug,
  type PublicCmsPageSlug,
} from "@elija-os/core/legal/infoPages";

export type SeoCopy = { title: string; description: string };

const HOME: Record<PublicLocale, SeoCopy> = {
  de: {
    title: "Elija OS — der ruhige visuelle Tagesplaner für Familien",
    description:
      "Sieh dir einen echten, anonymisierten Tag von Elija an: visueller Tagesplan, Routinen und Gesundheitsverlauf — ohne Anmeldung.",
  },
  en: {
    title: "Elija OS — the calm visual day planner for families",
    description:
      "See a real, scrubbed day from Elija: visual day plan, routines and health timeline — no sign-up required.",
  },
};

const SCIENCE: Record<PublicLocale, SeoCopy> = {
  de: {
    title: "Science Hub — die Forschung hinter Elija OS",
    description:
      "Warum visuelle Tagesstruktur, Reizreduktion und Routinen wirken: die Studienlage und Praxis hinter Elija OS, verständlich aufbereitet.",
  },
  en: {
    title: "Science Hub — the research behind Elija OS",
    description:
      "Why visual day structure, lower sensory load and routines work: the evidence and practice behind Elija OS, in plain language.",
  },
};

const PAGE_FALLBACK: Record<PublicLocale, SeoCopy> = {
  de: {
    title: "Seite nicht gefunden — Elija OS",
    description: "Elija OS — ein ruhiger visueller Tagesplaner für Familien.",
  },
  en: {
    title: "Page not found — Elija OS",
    description: "Elija OS — a calm visual day planner for families.",
  },
};

export function homeSeo(locale: PublicLocale): SeoCopy {
  return HOME[locale] ?? HOME.de;
}

export function scienceSeo(locale: PublicLocale): SeoCopy {
  return SCIENCE[locale] ?? SCIENCE.de;
}

export function cmsPageFallbackSeo(locale: PublicLocale): SeoCopy {
  return PAGE_FALLBACK[locale] ?? PAGE_FALLBACK.de;
}

/**
 * Legal package metadata. Static per slug and locale because `head()` runs
 * before i18n boots, and because the CMS copy of a legal page is a poor
 * description (it opens with an address block).
 */
const LEGAL: Record<LegalPageSlug, Record<PublicLocale, SeoCopy>> = {
  kontakt: {
    de: {
      title: "Kontakt — Elija OS",
      description:
        "Schreib uns: Fragen zu Elija OS, zur Familien-Zentrale oder zu deinem Konto — wir antworten persönlich.",
    },
    en: {
      title: "Contact — Elija OS",
      description:
        "Get in touch: questions about Elija OS, the family cockpit or your account — answered personally.",
    },
  },
  impressum: {
    de: {
      title: "Impressum — Elija OS",
      description: "Anbieterkennzeichnung nach § 5 DDG: Verantwortlicher und Kontaktdaten für Elija OS.",
    },
    en: {
      title: "Legal notice — Elija OS",
      description: "Provider identification for Elija OS: responsible person and contact details.",
    },
  },
  datenschutz: {
    de: {
      title: "Datenschutzerklärung — Elija OS",
      description:
        "Welche Daten Elija OS verarbeitet, warum, wie lange — und welche Rechte du nach DSGVO hast.",
    },
    en: {
      title: "Privacy policy — Elija OS",
      description:
        "What data Elija OS processes, why, for how long — and the rights you hold under the GDPR.",
    },
  },
  agb: {
    de: {
      title: "AGB — Elija OS",
      description: "Allgemeine Geschäftsbedingungen für die Nutzung von Elija OS und der Abos.",
    },
    en: {
      title: "Terms and conditions — Elija OS",
      description: "The terms that apply to using Elija OS and its subscriptions.",
    },
  },
  widerruf: {
    de: {
      title: "Widerrufsrecht — Elija OS",
      description: "Widerrufsbelehrung und Muster-Widerrufsformular für Verbraucher bei Elija OS.",
    },
    en: {
      title: "Right of withdrawal — Elija OS",
      description: "Withdrawal instructions and the model withdrawal form for Elija OS customers.",
    },
  },
  cookies: {
    de: {
      title: "Cookies — Elija OS",
      description:
        "Welche Cookies und lokalen Speicher Elija OS setzt — und warum es keine Werbe-Tracker sind.",
    },
    en: {
      title: "Cookies — Elija OS",
      description:
        "Which cookies and local storage Elija OS uses — and why none of them are ad trackers.",
    },
  },
  barrierefreiheit: {
    de: {
      title: "Barrierefreiheit — Elija OS",
      description:
        "Erklärung zur Barrierefreiheit: was Elija OS heute erfüllt, woran wir arbeiten und wie du Hürden meldest.",
    },
    en: {
      title: "Accessibility — Elija OS",
      description:
        "Accessibility statement: what Elija OS meets today, what we're working on and how to report barriers.",
    },
  },
};

export function legalSeo(slug: LegalPageSlug, locale: PublicLocale): SeoCopy {
  const entry = LEGAL[slug];
  return entry[locale] ?? entry.de;
}


/**
 * The two info pages (`/faq`, `/about`). Same reason as the legal map: `head()`
 * runs before i18n boots, and the CMS body makes a poor meta description.
 */
const INFO: Record<InfoPageSlug, Record<PublicLocale, SeoCopy>> = {
  faq: {
    de: {
      title: "FAQ — Fragen zu Elija OS",
      description:
        "Alle Fragen vor dem Kauf und zum ersten Tag: Geräte und iPad-Setup, Apple vs. Android, Kinderansicht, Einrichtung, Preise und Datenschutz.",
    },
    en: {
      title: "FAQ — questions about Elija OS",
      description:
        "Everything before you buy and for day one: devices and iPad setup, Apple vs Android, Kid View, setup, pricing and privacy.",
    },
  },
  about: {
    de: {
      title: "Über Elija OS — warum dieses System funktioniert",
      description:
        "Das Manifest hinter Elija OS: eine andere Verkabelung, Monotropismus, Predictive Coding — und warum ein verlässliches System entlastet.",
    },
    en: {
      title: "About Elija OS — why this system works",
      description:
        "The manifesto behind Elija OS: different wiring, monotropism, predictive coding — and why a reliable system takes the load off.",
    },
  },
};

export function infoSeo(slug: InfoPageSlug, locale: PublicLocale): SeoCopy {
  const entry = INFO[slug];
  return entry[locale] ?? entry.de;
}

/** One lookup for every CMS-backed public page (legal package + info pages). */
export function publicPageSeo(slug: PublicCmsPageSlug, locale: PublicLocale): SeoCopy {
  return isInfoPageSlug(slug) ? infoSeo(slug, locale) : legalSeo(slug, locale);
}

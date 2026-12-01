/** Shared schema.org JSON-LD builders for public pages — one source for brand, app and offers. */
import { PUBLIC_SITE } from "@/lib/publicMetadata";

export const ORGANIZATION = {
  "@type": "Organization",
  "@id": `${PUBLIC_SITE}/#organization`,
  name: "Elija OS",
  url: PUBLIC_SITE,
  logo: `${PUBLIC_SITE}/elija-logo.png`,
  founder: { "@id": `${PUBLIC_SITE}/#founder` },
  sameAs: ["https://ellasblog.de/autismus-und-familienalltag/"],
};

/**
 * Founder entity (E-E-A-T): facts only from the founder's letter and the Ellas Blog
 * interview — never add credentials, places or claims that are not in those texts.
 */
export const FOUNDER = {
  "@type": "Person",
  "@id": `${PUBLIC_SITE}/#founder`,
  name: "Alex Leeberg",
  jobTitle: "Gründer & Product Lead von Elija OS · Creative Director",
  description: "Vater von Elija, einem autistischen Jungen mit hohem Unterstützungsbedarf. Hat Elija OS als Zugangstechnologie für seinen Sohn entwickelt: visueller Tagesplan, Talker und Energie-Planung. Langjähriger Product Lead und Creative Director.",
  homeLocation: { "@type": "Place", name: "Utting am Ammersee, Bayern, Deutschland" },
  url: `${PUBLIC_SITE}/interview`,
  worksFor: { "@id": `${PUBLIC_SITE}/#organization` },
  knowsAbout: [
    "Autismus mit hohem Unterstützungsbedarf",
    "Unterstützte Kommunikation (UK / AAC)",
    "Visuelle Tagesstruktur",
    "Meltdowns und Übergänge im Familienalltag",
    "Energie und Belastung im Alltag autistischer Kinder",
    "High-Contrast-Bildkarten",
    "Produktentwicklung und Creative Direction",
    "Assistive Technologie und barrierefreies Design",
  ],
  sameAs: ["https://ellasblog.de/autismus-und-familienalltag/"],
  subjectOf: {
    "@type": "Article",
    name: "Autismus und Familienalltag mit Elija",
    url: "https://ellasblog.de/autismus-und-familienalltag/",
    publisher: { "@type": "Organization", name: "Ellas Blog" },
  },
};

/** `prices` = live catalogue amounts in euros ("9.90"); defaults only when the catalogue is unreachable. */
export function softwareApplication(locale: "de" | "en", prices?: { monthly?: string; lifetime?: string }) {
  return {
    "@type": "SoftwareApplication",
    "@id": `${PUBLIC_SITE}/#app`,
    name: "Elija OS",
    url: PUBLIC_SITE,
    applicationCategory: "HealthApplication",
    operatingSystem: "Web, iOS, Android (PWA)",
    inLanguage: ["de", "en"],
    description: locale === "en"
      ? "Visual day planner and talker (AAC) for autistic and non-speaking children and their families."
      : "Visueller Tagesplaner und Talker (UK) für autistische und nicht sprechende Kinder und ihre Familien.",
    audience: { "@type": "PeopleAudience", audienceType: locale === "en" ? "Families of autistic children with high support needs" : "Familien autistischer Kinder mit hohem Unterstützungsbedarf" },
    publisher: { "@id": ORGANIZATION["@id"] },
    offers: [
      { "@type": "Offer", name: locale === "en" ? "Monthly" : "Monatlich", price: prices?.monthly ?? "9.90", priceCurrency: "EUR", url: `${PUBLIC_SITE}/preise` },
      { "@type": "Offer", name: "Lifetime", price: prices?.lifetime ?? "179.00", priceCurrency: "EUR", url: `${PUBLIC_SITE}/preise` },
    ],
  };
}

export function breadcrumbs(items: Array<{ name: string; path: string }>) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${PUBLIC_SITE}${it.path}` })),
  };
}

/** One `<script type="application/ld+json">` entry with an @graph. */
export function jsonLdScript(nodes: object[]) {
  // The organisation links its founder by @id, so every graph carrying it also carries the Person.
  const withFounder = nodes.includes(ORGANIZATION) && !nodes.includes(FOUNDER) ? [...nodes, FOUNDER] : nodes;
  return { type: "application/ld+json", children: JSON.stringify({ "@context": "https://schema.org", "@graph": withFounder }) };
}

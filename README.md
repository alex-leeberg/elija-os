# Elija OS

**Visueller Tagesplaner, Bildkarten-Talker (AAC/UK) und Gezeiten-Energiemodell für autistische Kinder und ihre Familien.**

> **Live-Demo (ohne Anmeldung):** [https://elija.life/erleben](https://elija.life/erleben)

Elija OS ist eine offene, familienzentrierte Alltagshilfe: Kinder sehen auf einem ruhigen Tablet-Bildschirm genau das, was *jetzt* dran ist, können über einen integrierten Bildkarten-Talker eigene Wünsche und Pausen ausdrücken, während Eltern den Tag live vom Smartphone aus anpassen – inklusive des Gezeiten-Energiemodells zur frühzeitigen Entlastung vor Überforderung.

---

## Kernfunktionen

- **Visueller Tagesplaner (TEACCH-inspiriert):** Ruhige „Jetzt“-Ansicht für Kinder, Live-Steuerung und Tagesvorlagen für Eltern, wiederholbare Aktivitäten ohne künstliche Cooldowns, Nachtmodus und Fokus-Modus.
- **Integrierter Bildkarten-Talker (AAC / UK):** Große, motorikfreundliche Kacheln, „Ich möchte …“-Wunschsystem mit Versprechen/Sanduhr-Timer, Pausen- und Hilfekarten sowie konsistente Sprachausgabe (Aufnahmen oder kostenlose Geräte-Stimme als Fallback).
- **Gezeiten-Energiemodell:** Zwei-Achsen-Bewertung (Start-Aufwand & Energie-Wirkung danach), Übergangskosten, Sequenz-Analyse und Puffer-Hinweise für entspanntere Tage.
- **Offline-Resilienz (Flugmodus-Basis):** Lokaler Lese-Snapshot, IndexedDB-Bild- und Audio-Cache sowie Abschluss-Outbox für die Kinderansicht.

---

## Architektur

- **Pure-Logic-Kern (`packages/core`, `@elija-os/core`):** Framework-freie TypeScript-Module für Planer, Energie-Buchhaltung, Talker-Auflösung, Offline-Readiness und Zeitzonen-Logik (Europe/Berlin).
- **Frontend & Full-Stack (`src/`):** React 19, TanStack Start v1, Tailwind CSS v4, i18next (DE/EN).
- **Datenbank & Mandantentrennung (`supabase/`):** PostgreSQL mit strikter Row-Level Security (RLS) pro Familie.

---

## Lokaler Schnellstart

Voraussetzungen: [Bun](https://bun.sh/) (v1.2+) und optional die [Supabase CLI](https://supabase.com/docs/guides/cli) für eine lokale PostgreSQL-Instanz.

```bash
# 1. Abhängigkeiten installieren
bun install

# 2. Umgebungsvariablen anlegen
cp .env.example .env

# 3. (Optional) Lokale Datenbank starten & Core-Schema + Klar-Seed einspielen
supabase start
supabase db reset

# 4. Tests ausführen (Core & App)
bun run test

# 5. Entwicklungsserver starten
bun run dev
```

### „Klar“-Symbolset oder eigene Bildkarten in den lokalen Storage laden

Um das Repository schlank zu halten, liegen Binärbilder nicht direkt in Git. Eigene Bilder oder ein entpacktes „Klar“-Asset-Paket (PNG/WebP) lassen sich mit einem Befehl in den lokalen `symbol-assets`-Bucket laden:

```bash
SUPABASE_URL="http://127.0.0.1:54321" \
SUPABASE_SERVICE_ROLE_KEY="<dein-lokaler-service-role-key>" \
bun run scripts/seed-klar-storage.ts ./pfad/zu/klar-bildern
```

Familien können jederzeit auch direkt in der App eigene Fotos hochladen.

---

## Roadmap (Prototype Fund 2026 & Self-Hosting)

- **Docker Compose One-Click-Stack:** Vorkonfiguriertes Self-Hosting-Bundle für Familien-Server & Raspberry Pi / Home-Labs.
- **Vollwertige Offline-First-PWA:** Lokale Plan-Mutationen mit deterministischer Konfliktauflösung bei Wiederverbindung.
- **Offenes Austauschformat (JSON):** Export und Import von Tagesplänen, Routinen und Aktivitäten ohne Vendor-Lock-in.

---

## Lizenz & Urheberrecht

- **Quellcode:** Lizenziert unter der **GNU Affero General Public License v3.0 (AGPL-3.0)** – siehe [`LICENSE`](./LICENSE).
- **Symbolset „Klar“:** Für die Open-Source- und Self-Hosting-Nutzung im Rahmen von Elija OS bereitgestellt.
- **Marken & proprietäre Medien:** Die Marke **Elija OS**, die kuratierten Zusatz-Bildwelten (z. B. Bären-Illustrationen, Echte-Welt-Fotografien, Hoher Kontrast) sowie redaktionelle Ratgeberinhalte auf [elija.life](https://elija.life) sind **nicht** Teil der AGPL-3.0-Lizenz und bleiben urheberrechtlich geschützt.
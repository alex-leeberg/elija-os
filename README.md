# Elija OS

**Freie Software für visuelle Tagesstruktur, Unterstützte Kommunikation (AAC / Talker) und Überlastungsschutz im Alltag autistischer Kinder.**

Elija OS verbindet erstmals drei Werkzeuge, die im Familien-, Kita- und Schulalltag untrennbar zusammengehören:
1. **Visueller Tagesplaner:** Reduzierte „Jetzt / Als Nächstes“-Ansicht für das Kind, Echtzeit-Planung und sanfte Übergänge (optische Sanduhr, „Sanftes Nein“) für Bezugspersonen.
2. **Integrierter Talker (AAC):** Sprechende Bildkarten inklusive jederzeit erreichbarer Schutz-Aussagen (*„Pause“*, *„Zu laut“*, *„Hilfe“*) und Nachtmodus.
3. **Gezeiten-Energiemodell:** Macht verzögerte Reizverarbeitung und den unsichtbaren Energie-Akku im Tagesverlauf sichtbar, um Meltdowns und Shutdowns frühzeitig abzufangen.

---

## Live-Demo & Projektseite

- **Interaktive Echtzeit-Demo (Kinder-Tablet & Eltern-Handy nebeneinander):** [https://elija.life/erleben](https://elija.life/erleben)
- **Wissenschaftliche Grundlagen & Ratgeber:** [https://elija.life/autismus](https://elija.life/autismus)

---

## Architektur & Repository-Struktur

- `packages/core` (`@elija-os/core`) – Isolierte Fachlogik (Tagesplaner, Talker, Gezeiten-Energiemodell, Datenschutzfilter) mit automatisierter Vitest-Testsuite
- `src/` – Frontend-Applikation (TypeScript, React 19, TanStack Start, Tailwind CSS, Radix UI, i18next DE/EN)
- `supabase/` – Datenbank-Schema (PostgreSQL mit strikter Row-Level-Security) & Realtime-Synchronisation

### Roadmap: Unabhängiger Offline- & Self-Hosting-Kern
Aktuell entwickeln wir Elija OS zu einer vollständig cloud- und internetunabhängigen Lösung weiter:
- **Reproduzierbares Self-Hosting** via Docker Compose (ohne proprietäre Cloud- oder KI-Abhängigkeiten) für Familien, Kitas, Förderschulen und Therapiepraxen
- **Bidirektionale Offline-Sync-Engine** (PWA / IndexedDB) für verlässlichen Betrieb ohne WLAN
- **Offenes JSON-Austauschformat** für Tagespläne, Talker-Boards und Symbolsets (u. a. ARASAAC-Integration)

---

## LLizenz
Der Quellcode von Elija OS steht unter der freien GNU Affero General Public License v3.0 (AGPL-3.0).(Hinweis: Eigene Markenkennzeichen und proprietäre Illustrations-Sets auf elija.life sind separat urheberrechtlich geschützt; der offene Kern unterstützt freie Symbolsammlungen wie ARASAAC sowie eigene Fotos.)

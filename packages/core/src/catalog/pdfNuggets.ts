/**
 * Knowledge nuggets printed below each picture card PDF. Approved copy (PO,
 * 2026-11-13, v2 fridge cards); every science claim is taken from a published Science Hub study
 * and carries its real source + study slug. Never add a nugget without a source.
 */
export type PdfNuggetTopic = "monotropism" | "processing-time" | "sensory-filter" | "highways" | "tide";
export interface PdfNugget {
  id: number;
  topic: PdfNuggetTopic;
  headline: string;
  core: string;
  tip: string;
  source: string;
  /** Science Hub slug → elija.life/science/<slug>; null = Elija OS page. */
  studySlug: string | null;
  link: string;
}

const s = (slug: string) => `elija.life/science/${slug}`;

export const PDF_NUGGETS: PdfNugget[] = [
  { id: 1, topic: "monotropism", headline: "Zurufe prallen ab: Erst 30 Sekunden in die Welt des Kindes eintauchen, dann wechseln.",
    core: "Autistische Gehirne arbeiten oft monotrop – wie ein Scheinwerfer, der mit voller Kraft auf ein einziges Thema gerichtet ist. Ein abrupter Abbruch fühlt sich neurologisch wie ein Notbremsen aus voller Fahrt an.",
    tip: "Ein Zuruf aus dem Nebenzimmer dringt kaum durch den Fokus-Tunnel. Besser: Direkt zum Kind gehen, auf Augenhöhe kurz würdigen, was es gerade tut („Du baust ja eine große Brücke!“), und erst dann die nächste Bildkarte ruhig ins Blickfeld halten.",
    source: "Murray, Lesser & Lawson (2005) · Autism", studySlug: "attention-monotropism-autism", link: s("attention-monotropism-autism") },
  { id: 2, topic: "processing-time", headline: "Nach jeder Frage langsam bis zehn zählen: Ein Bild bleibt stehen, Worte verfliegen.",
    core: "Gesprochene Sprache ist flüchtig: Sobald ein Wort verklingt, muss das Gehirn es mühsam aus dem Hörspeicher rekonstruieren. Wer sofort nachhakt („Hast du mich gehört?“), überschreibt diesen Speicher – und der Countdown beginnt von vorn.",
    tip: "Nach einer Frage oder Aufforderung: Innerlich ruhig bis zehn zählen, keinen Augenkontakt erzwingen und nicht nachfragen. Noch besser: Eine Bildkarte zeigen oder bereitlegen – ein Bild bleibt sichtbar stehen und läuft nicht weg.",
    source: "Prizant (1983) · Journal of Speech and Hearing Disorders", studySlug: "gestalt-language-processing-autism-prizant", link: s("gestalt-language-processing-autism-prizant") },
  { id: 3, topic: "highways", headline: "Das Gehirn braucht Bremsweg: Eine sichtbare Zwischenstation statt „Sofort aufhören!“.",
    core: "Im Gehirn steuern zwei Botenstoffe das Handeln: Glutamat gibt Gas, GABA tritt auf die Bremse. Bei autistischen Menschen ist die hemmende GABA-Wirkung oft reduziert. Das Kind will meist kooperieren, aber das Nervensystem kann die laufende Handlung nicht schlagartig stoppen.",
    tip: "Ein abrupter Abbruch überfordert die biologische Handlungsbremse. Eine greifbare Zwischenstation hilft beim Ausrollen: Statt „Hör sofort auf zu spielen!“ lieber „Noch genau zwei Puzzleteile, dann kommt die Karte Zähneputzen“.",
    source: "Robertson, Ratai & Kanwisher (2016) · Current Biology", studySlug: "reduced-gabaergic-action-in-autism", link: s("reduced-gabaergic-action-in-autism") },
  { id: 4, topic: "sensory-filter", headline: "Wenn Pflege oder Anziehen eskalieren: Es ist oft kein Trotz, sondern echter Sinnesschmerz.",
    core: "Neurotypische Gehirne blenden Hintergrundreize automatisch aus. Bei Autismus fehlt dieser Reizdämpfer oft: Das Surren der Lampe, kratzende Kleidungsetiketten oder scharfe Zahnpasta treffen das Nervensystem ungebremst und gleichzeitig.",
    tip: "Wehrt sich ein Kind im Bad oder beim Anziehen, schützt es sich meist vor Reizüberflutung. Hilfreich sind reizarme Alternativen: gedimmtes Licht, milde Zahnpasta ohne Schaum und Minze, weiche Kleidung ohne Etiketten und ein klarer Ablauf mit Bildkarten.",
    source: "Tang et al. (2014) · Neuron", studySlug: "mtor-dependent-macroautophagy-synaptic-pruning", link: s("mtor-dependent-macroautophagy-synaptic-pruning") },
  { id: 5, topic: "sensory-filter", headline: "Im Meltdown nicht diskutieren oder belehren: Reize senken und ruhige Sicherheit geben.",
    core: "Ist das Nervensystem überflutet, schaltet das unbewusste Alarmsystem des Körpers auf Überlebenskampf (Fight-or-Flight). Das Sprach- und Logikzentrum ist dann biologisch blockiert – ein Meltdown ist kein Erziehungsfehler oder Wutanfall, sondern ein Notfallreflex.",
    tip: "In der akuten Krise helfen weder Diskussionen noch Erklärungen. Licht und Geräusche dimmen, schützend den Raum sichern und als ruhiger Fels da sein. Erklären und Reflektieren erst, wenn der biologische Puls wieder völlig normal ist.",
    source: "Porges (2007) · Biological Psychology", studySlug: "polyvagal-perspective-autism", link: s("polyvagal-perspective-autism") },
  { id: 6, topic: "tide", headline: "Die innere Tankanzeige warnt oft zu spät: Feste Trink-, Ess- und Pausenanker setzen.",
    core: "Interozeption ist die Wahrnehmung innerer Körpersignale wie Hunger, Durst, Harndrang oder Erschöpfung. Viele autistische Menschen spüren diese Signale erst, wenn der biologische Akku bereits tiefrot ist – der Zusammenbruch kommt dann scheinbar „aus dem Nichts“.",
    tip: "Hilfreich ist es, Trinken, Essen und Ruhe schon vorab einzuplanen, bevor das Kind etwas meldet. Feste Ritual-Karten im Tagesplan (wie der Becher Wasser nach der Schule oder eine Kuschelpause um 14 Uhr) fangen den Energiesturz rechtzeitig ab.",
    source: "Williams et al. (2023) · Journal of Autism and Developmental Disorders", studySlug: "interoception-autism-williams", link: s("interoception-autism-williams") },
  { id: 7, topic: "tide", headline: "Freude kostet auch Energie: Nach Highlights immer eine Ausrollstrecke einplanen.",
    core: "Eine Aktivität kann großen Spaß machen und das Nervensystem dennoch stark beanspruchen. In der Begeisterung merken Kinder nicht, wie der innere Akku schmilzt. Stunden später oder am nächsten Tag kommt dann die unvermeidliche Nachwirkung.",
    tip: "Nach aufregenden Terminen oder Ausflügen (Kindergeburtstag, Schwimmbad, Spielplatz) tut eine feste Erholungs- und Reizpause gut, bevor die nächste Pflichtaufgabe kommt. So kann sich das Nervensystem in Ruhe wieder aufladen.",
    source: "Elija OS Gezeitenmodell", studySlug: null, link: "elija.life/energie" },
  { id: 8, topic: "monotropism", headline: "Direkte Befehle vermeiden: Den visuellen Plan als neutralen Boten nutzen.",
    core: "Bei extremer Anforderungsvermeidung (PDA) löst eine direkte Aufforderung („Zieh jetzt die Jacke an!“) sofort massiven Kontrollverlust-Stress aus. Das Kind verweigert nicht aus Unwillen, sondern aus biologischer Panik vor Fremdbestimmung.",
    tip: "Nimm den persönlichen Druck aus der Situation. Formuliere nicht von Mensch zu Mensch als Befehl, sondern neutral über den Plan: „Schau mal, der Plan zeigt: Als Nächstes kommen die Schuhe“. Der Plan ist der neutrale Dritte.",
    source: "O'Nions et al. (2021) · Advances in Neurodevelopmental Disorders", studySlug: "extreme-demand-avoidance-onions", link: s("extreme-demand-avoidance-onions") },
  { id: 9, topic: "sensory-filter", headline: "Kein Zwang am Esstisch: Speisen trennen und vertraute Safe Foods anbieten.",
    core: "ARFID (Vermeidend-restriktive Essstörung) ist keine Laune oder Verwöhntheit. Unbekannte Gerüche, Texturen oder vermischte Saucen lösen im Mund echte sensorische Alarmreaktionen und Ekelreflexe aus.",
    tip: "Druck oder Probier-Zwang am Tisch verstärken die biologische Abwehr nur. Entlastend wirkt es, Speisen auf dem Teller sauber getrennt anzurichten und bei jeder Mahlzeit mindestens ein sicheres, vertrautes Essen (Safe Food) bereitzustellen.",
    source: "Sader et al. (2025) · International Journal of Eating Disorders", studySlug: "arfid-autism-co-occurrence-sader", link: s("arfid-autism-co-occurrence-sader") },
  { id: 10, topic: "highways", headline: "Überraschungen kosten Kraft: Dieselbe Reihenfolge schenkt dem Gehirn Sicherheit.",
    core: "Das Gehirn gleicht Sinnesreize ständig mit Erwartungsmustern ab. Jede unangekündigte Planänderung zwingt das Nervensystem zu enormer Rechenleistung. Gleiche Abläufe nehmen dem Gehirn diese Last ab und schaffen Ruhe.",
    tip: "Wenn sich ein Termin oder Ablauf ändert, hilft frühzeitige Sichtbarkeit: Hänge die Bildkarten im Tagesplan schon vorab gemeinsam um, damit das Auge die Veränderung in Ruhe verarbeiten kann.",
    source: "Pellicano & Burr (2012) · Trends in Cognitive Sciences", studySlug: "bayesian-explanation-autistic-perception", link: s("bayesian-explanation-autistic-perception") },
  { id: 11, topic: "tide", headline: "Fähigkeiten gehen verloren? Ein Zeichen akuter Erschöpfung, kein Rückschritt.",
    core: "Wenn ein Kind plötzlich Dinge verlernt, die es längst konnte (z. B. Schuhe binden, Sprache), liegt das oft an chronischer Überlastung durch Masking und Reize. Das Nervensystem schaltet Nebenfunktionen ab, um das System zu schützen.",
    tip: "Jetzt hilft Entlastung mehr als Üben: Anforderungen deutlich senken, Termine streichen, Ruheräume öffnen und die Reize über mehrere Wochen klein halten. So bekommt der Akku Zeit, sich zu erholen – und die Fähigkeiten kehren meist zurück.",
    source: "Raymaker et al. (2020) · Autism in Adulthood", studySlug: "autistic-burnout-raymaker", link: s("autistic-burnout-raymaker") },
  { id: 12, topic: "highways", headline: "Schafft den ersten Schritt nicht: In sichtbare Mini-Schritte zerlegen statt antreiben.",
    core: "Das Starten und Strukturieren von Aufgaben („Zieh dich an“) erfordert komplexe neuronale Steuerfunktionen. Bei exekutiver Dysfunktion weiß das Gehirn nicht, wo es anfangen soll, und friert ein – trotz höchster Intelligenz.",
    tip: "Große Aufträge („Mach dein Zimmer sauber“) werden leichter, wenn man sie in sichtbare Einzelschritte zerlegt: Zeige erst die Socken-Karte, dann die Hosen-Karte. Ein Schritt nach dem anderen löst die Blockade.",
    source: "Hill (2004) · Trends in Cognitive Sciences", studySlug: "executive-dysfunction-in-autism", link: s("executive-dysfunction-in-autism") },
];

/** Care/hygiene activities (bathing, dressing, grooming) always get the sensory nugget 04. */
const CARE_PATTERN = /(z(ae|ä)hne|teeth|brush|haare|hair|anzieh|dress|dusch|shower|bad(en)?\b|bath|w(ae|ä)sch|wash|n(ae|ä)gel|nail|k(ae|ä)mm|comb|creme|eincremen|toilette|toilet|windel|diaper|ausziehen|undress|schlafanzug|pyjama|pajama)/i;
export const isCareActivity = (seed: string) => CARE_PATTERN.test(seed);

/** Stable pick per card: same activity + theme always prints the same nugget, spread evenly across the catalogue. */
export function nuggetFor(seed: string, list: PdfNugget[] = PDF_NUGGETS): PdfNugget {
  if (isCareActivity(seed)) { const care = list.find((n) => n.id === 4); if (care) return care; }
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return list[(h >>> 0) % list.length];
}

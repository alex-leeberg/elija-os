/**
 * Top-100 lead-magnet set (PO-approved v2, 2026-11-13): 100 activities, each with exactly one
 * fridge card — 80 science cards (real Science Hub sources) or 20 Elija OS cards. Generated from
 * the reviewed workbook; edit the copy there first, never invent science facts here.
 */
export interface Top100Knowledge { id: number; headline: string; core: string; tip: string; source: string; link: string; image: number }
export interface Top100Promo { id: string; headline: string; paper: string; app: string; image: number }
export interface Top100Activity { nr: number; title: string; key: string; card: string }
export const TOP100_DEMO_URL = "https://elija.life/demo";

export const TOP100_KNOWLEDGE: Top100Knowledge[] = [
 {
  "id": 1,
  "headline": "Zurufe prallen ab: Erst 30 Sekunden in die Welt des Kindes eintauchen, dann wechseln.",
  "core": "Autistische Gehirne arbeiten oft monotrop – wie ein Scheinwerfer, der mit voller Kraft auf ein einziges Thema gerichtet ist. Ein abrupter Abbruch fühlt sich neurologisch wie ein Notbremsen aus voller Fahrt an.",
  "tip": "Ein Zuruf aus dem Nebenzimmer dringt kaum durch den Fokus-Tunnel. Besser: Direkt zum Kind gehen, auf Augenhöhe kurz würdigen, was es gerade tut („Du baust ja eine große Brücke!“), und erst dann die nächste Bildkarte ruhig ins Blickfeld halten.",
  "source": "Murray, Lesser & Lawson (2005) · Autism",
  "link": "elija.life/science/attention-monotropism-autism",
  "image": 1
 },
 {
  "id": 2,
  "headline": "Nach jeder Frage langsam bis zehn zählen: Ein Bild bleibt stehen, Worte verfliegen.",
  "core": "Gesprochene Sprache ist flüchtig: Sobald ein Wort verklingt, muss das Gehirn es mühsam aus dem Hörspeicher rekonstruieren. Wer sofort nachhakt („Hast du mich gehört?“), überschreibt diesen Speicher – und der Countdown beginnt von vorn.",
  "tip": "Nach einer Frage oder Aufforderung: Innerlich ruhig bis zehn zählen, keinen Augenkontakt erzwingen und nicht nachfragen. Noch besser: Eine Bildkarte zeigen oder bereitlegen – ein Bild bleibt sichtbar stehen und läuft nicht weg.",
  "source": "Prizant (1983) · Journal of Speech and Hearing Disorders",
  "link": "elija.life/science/gestalt-language-processing-autism-prizant",
  "image": 2
 },
 {
  "id": 3,
  "headline": "Das Gehirn braucht Bremsweg: Eine sichtbare Zwischenstation statt „Sofort aufhören!“.",
  "core": "Im Gehirn steuern zwei Botenstoffe das Handeln: Glutamat gibt Gas, GABA tritt auf die Bremse. Bei autistischen Menschen ist die hemmende GABA-Wirkung oft reduziert. Das Kind will meist kooperieren, aber das Nervensystem kann die laufende Handlung nicht schlagartig stoppen.",
  "tip": "Ein abrupter Abbruch überfordert die biologische Handlungsbremse. Eine greifbare Zwischenstation hilft beim Ausrollen: Statt „Hör sofort auf zu spielen!“ lieber „Noch genau zwei Puzzleteile, dann kommt die Karte Zähneputzen“.",
  "source": "Robertson, Ratai & Kanwisher (2016) · Current Biology",
  "link": "elija.life/science/reduced-gabaergic-action-in-autism",
  "image": 3
 },
 {
  "id": 4,
  "headline": "Wenn Pflege oder Anziehen eskalieren: Es ist oft kein Trotz, sondern echter Sinnesschmerz.",
  "core": "Neurotypische Gehirne blenden Hintergrundreize automatisch aus. Bei Autismus fehlt dieser Reizdämpfer oft: Das Surren der Lampe, kratzende Kleidungsetiketten oder scharfe Zahnpasta treffen das Nervensystem ungebremst und gleichzeitig.",
  "tip": "Wehrt sich ein Kind im Bad oder beim Anziehen, schützt es sich meist vor Reizüberflutung. Hilfreich sind reizarme Alternativen: gedimmtes Licht, milde Zahnpasta ohne Schaum und Minze, weiche Kleidung ohne Etiketten und ein klarer Ablauf mit Bildkarten.",
  "source": "Tang et al. (2014) · Neuron",
  "link": "elija.life/science/mtor-dependent-macroautophagy-synaptic-pruning",
  "image": 4
 },
 {
  "id": 5,
  "headline": "Im Meltdown nicht diskutieren oder belehren: Reize senken und ruhige Sicherheit geben.",
  "core": "Ist das Nervensystem überflutet, schaltet das unbewusste Alarmsystem des Körpers auf Überlebenskampf (Fight-or-Flight). Das Sprach- und Logikzentrum ist dann biologisch blockiert – ein Meltdown ist kein Erziehungsfehler oder Wutanfall, sondern ein Notfallreflex.",
  "tip": "In der akuten Krise helfen weder Diskussionen noch Erklärungen. Licht und Geräusche dimmen, schützend den Raum sichern und als ruhiger Fels da sein. Erklären und Reflektieren erst, wenn der biologische Puls wieder völlig normal ist.",
  "source": "Porges (2007) · Biological Psychology",
  "link": "elija.life/science/polyvagal-perspective-autism",
  "image": 5
 },
 {
  "id": 6,
  "headline": "Die innere Tankanzeige warnt oft zu spät: Feste Trink-, Ess- und Pausenanker setzen.",
  "core": "Interozeption ist die Wahrnehmung innerer Körpersignale wie Hunger, Durst, Harndrang oder Erschöpfung. Viele autistische Menschen spüren diese Signale erst, wenn der biologische Akku bereits tiefrot ist – der Zusammenbruch kommt dann scheinbar „aus dem Nichts“.",
  "tip": "Hilfreich ist es, Trinken, Essen und Ruhe schon vorab einzuplanen, bevor das Kind etwas meldet. Feste Ritual-Karten im Tagesplan (wie der Becher Wasser nach der Schule oder eine Kuschelpause um 14 Uhr) fangen den Energiesturz rechtzeitig ab.",
  "source": "Williams et al. (2023) · Journal of Autism and Developmental Disorders",
  "link": "elija.life/science/interoception-autism-williams",
  "image": 6
 },
 {
  "id": 7,
  "headline": "Freude kostet auch Energie: Nach Highlights immer eine Ausrollstrecke einplanen.",
  "core": "Eine Aktivität kann großen Spaß machen und das Nervensystem dennoch stark beanspruchen. In der Begeisterung merken Kinder nicht, wie der innere Akku schmilzt. Stunden später oder am nächsten Tag kommt dann die unvermeidliche Nachwirkung.",
  "tip": "Nach aufregenden Terminen oder Ausflügen (Kindergeburtstag, Schwimmbad, Spielplatz) tut eine feste Erholungs- und Reizpause gut, bevor die nächste Pflichtaufgabe kommt. So kann sich das Nervensystem in Ruhe wieder aufladen.",
  "source": "Elija OS Gezeitenmodell",
  "link": "elija.life/energie",
  "image": 7
 },
 {
  "id": 8,
  "headline": "Direkte Befehle vermeiden: Den visuellen Plan als neutralen Boten nutzen.",
  "core": "Bei extremer Anforderungsvermeidung (PDA) löst eine direkte Aufforderung („Zieh jetzt die Jacke an!“) sofort massiven Kontrollverlust-Stress aus. Das Kind verweigert nicht aus Unwillen, sondern aus biologischer Panik vor Fremdbestimmung.",
  "tip": "Nimm den persönlichen Druck aus der Situation. Formuliere nicht von Mensch zu Mensch als Befehl, sondern neutral über den Plan: „Schau mal, der Plan zeigt: Als Nächstes kommen die Schuhe“. Der Plan ist der neutrale Dritte.",
  "source": "O'Nions et al. (2021) · Advances in Neurodevelopmental Disorders",
  "link": "elija.life/science/extreme-demand-avoidance-onions",
  "image": 8
 },
 {
  "id": 9,
  "headline": "Kein Zwang am Esstisch: Speisen trennen und vertraute Safe Foods anbieten.",
  "core": "ARFID (Vermeidend-restriktive Essstörung) ist keine Laune oder Verwöhntheit. Unbekannte Gerüche, Texturen oder vermischte Saucen lösen im Mund echte sensorische Alarmreaktionen und Ekelreflexe aus.",
  "tip": "Druck oder Probier-Zwang am Tisch verstärken die biologische Abwehr nur. Entlastend wirkt es, Speisen auf dem Teller sauber getrennt anzurichten und bei jeder Mahlzeit mindestens ein sicheres, vertrautes Essen (Safe Food) bereitzustellen.",
  "source": "Sader et al. (2025) · International Journal of Eating Disorders",
  "link": "elija.life/science/arfid-autism-co-occurrence-sader",
  "image": 9
 },
 {
  "id": 10,
  "headline": "Überraschungen kosten Kraft: Dieselbe Reihenfolge schenkt dem Gehirn Sicherheit.",
  "core": "Das Gehirn gleicht Sinnesreize ständig mit Erwartungsmustern ab. Jede unangekündigte Planänderung zwingt das Nervensystem zu enormer Rechenleistung. Gleiche Abläufe nehmen dem Gehirn diese Last ab und schaffen Ruhe.",
  "tip": "Wenn sich ein Termin oder Ablauf ändert, hilft frühzeitige Sichtbarkeit: Hänge die Bildkarten im Tagesplan schon vorab gemeinsam um, damit das Auge die Veränderung in Ruhe verarbeiten kann.",
  "source": "Pellicano & Burr (2012) · Trends in Cognitive Sciences",
  "link": "elija.life/science/bayesian-explanation-autistic-perception",
  "image": 10
 },
 {
  "id": 11,
  "headline": "Fähigkeiten gehen verloren? Ein Zeichen akuter Erschöpfung, kein Rückschritt.",
  "core": "Wenn ein Kind plötzlich Dinge verlernt, die es längst konnte (z. B. Schuhe binden, Sprache), liegt das oft an chronischer Überlastung durch Masking und Reize. Das Nervensystem schaltet Nebenfunktionen ab, um das System zu schützen.",
  "tip": "Jetzt hilft Entlastung mehr als Üben: Anforderungen deutlich senken, Termine streichen, Ruheräume öffnen und die Reize über mehrere Wochen klein halten. So bekommt der Akku Zeit, sich zu erholen – und die Fähigkeiten kehren meist zurück.",
  "source": "Raymaker et al. (2020) · Autism in Adulthood",
  "link": "elija.life/science/autistic-burnout-raymaker",
  "image": 11
 },
 {
  "id": 12,
  "headline": "Schafft den ersten Schritt nicht: In sichtbare Mini-Schritte zerlegen statt antreiben.",
  "core": "Das Starten und Strukturieren von Aufgaben („Zieh dich an“) erfordert komplexe neuronale Steuerfunktionen. Bei exekutiver Dysfunktion weiß das Gehirn nicht, wo es anfangen soll, und friert ein – trotz höchster Intelligenz.",
  "tip": "Große Aufträge („Mach dein Zimmer sauber“) werden leichter, wenn man sie in sichtbare Einzelschritte zerlegt: Zeige erst die Socken-Karte, dann die Hosen-Karte. Ein Schritt nach dem anderen löst die Blockade.",
  "source": "Hill (2004) · Trends in Cognitive Sciences",
  "link": "elija.life/science/executive-dysfunction-in-autism",
  "image": 12
 },
 {
  "id": 13,
  "headline": "Gleiche Wege, gleiche Reihenfolge: Wiederholung ist für das Kind Erholung.",
  "core": "Wahrnehmung entsteht aus dem Abgleich von Sinnesreizen und Erfahrungswerten. Das autistische Gehirn nutzt diese Erfahrungswerte schwächer – die Welt wird nicht geglättet, sondern jedes Mal neu und ungefiltert wahrgenommen.",
  "tip": "Bekannte Abläufe sind kein Stillstand, sondern Entlastung. Halte die Reihenfolge im Alltag möglichst gleich, zum Beispiel beim Zubettgehen: Pyjama, Zähne, Buch, Licht aus – jeden Abend gleich.",
  "source": "Pellicano & Burr (2012) · Trends in Cognitive Sciences",
  "link": "elija.life/science/bayesian-explanation-autistic-perception",
  "image": 10
 },
 {
  "id": 14,
  "headline": "Neue Orte vorher zeigen: Fotos machen das Unbekannte ein Stück bekannt.",
  "core": "Weil Erfahrungswerte die Wahrnehmung weniger glätten, trifft eine fremde Umgebung das Kind mit voller Präzision und ohne Filter. Neues wirkt dadurch oft „zu real“ und überwältigend.",
  "tip": "Vor einem Ausflug, Arzttermin oder neuen Kita-Raum helfen Fotos und Bildkarten des Ortes. Gemeinsam am Vortag anschauen und ruhig sagen, was dort passiert.",
  "source": "Pellicano & Burr (2012) · Trends in Cognitive Sciences",
  "link": "elija.life/science/bayesian-explanation-autistic-perception",
  "image": 10
 },
 {
  "id": 15,
  "headline": "Kleine Änderung, große Wirkung: Auch ein neuer Becher ist für das Kind neu.",
  "core": "Das autistische Gehirn nimmt die Welt sehr genau und kaum durch Vorwissen geglättet wahr. Was Erwachsene als Kleinigkeit übersehen, wird vom Kind als echte Veränderung registriert.",
  "tip": "Kleine Wechsel (anderer Teller, neue Zahnbürste, umgestelltes Zimmer) lieber ankündigen und zeigen, statt sie einfach geschehen zu lassen. Wenn möglich, Altes und Neues eine Weile nebeneinander anbieten.",
  "source": "Pellicano & Burr (2012) · Trends in Cognitive Sciences",
  "link": "elija.life/science/bayesian-explanation-autistic-perception",
  "image": 10
 },
 {
  "id": 16,
  "headline": "Routinen sind kein Sturkopf: Sie sind ein Schutzschild gegen eine zu laute Welt.",
  "core": "Ohne geglättete Erwartungen muss das Gehirn jede Situation neu und ungefiltert verarbeiten. Feste Routinen schaffen dagegen Vorhersehbarkeit – das macht die Welt berechenbarer.",
  "tip": "Hält das Kind an einem Ritual fest, hilft Verständnis mehr als Diskussion. Rituale lassen sich behutsam erweitern, wenn sie sichtbar im Plan stehen und das Kind die Änderung vorher sieht.",
  "source": "Pellicano & Burr (2012) · Trends in Cognitive Sciences",
  "link": "elija.life/science/bayesian-explanation-autistic-perception",
  "image": 10
 },
 {
  "id": 17,
  "headline": "Der Wechsel ist die schwerste Aufgabe: Übergänge verdienen eigene Zeit.",
  "core": "Glutamat wirkt im Gehirn wie ein Gaspedal, GABA wie eine Bremse. Im autistischen Gehirn funktioniert das Gaspedal, doch die Bremswirkung ist deutlich reduziert. Begonnene Handlungen lassen sich nicht einfach wegbremsen.",
  "tip": "Plane Übergänge als eigenen Schritt ein, nicht als Nebensache. Zwischen Spielen und Essen etwa eine kurze Karte „Hände waschen“ – das gibt dem Gehirn einen Bremsweg.",
  "source": "Robertson, Ratai & Kanwisher (2016) · Current Biology",
  "link": "elija.life/science/reduced-gabaergic-action-in-autism",
  "image": 3
 },
 {
  "id": 18,
  "headline": "Hyperfokus braucht ein Ende mit Ansage: Lieber Mengen als Minuten.",
  "core": "Weil die hemmende GABA-Wirkung reduziert ist, löst das Abbrechen eines Hyperfokus starken Stress aus. Das Nervensystem kann die laufende Handlung nicht schlagartig stoppen.",
  "tip": "Ein konkretes Ende ist leichter als „gleich“: „Noch drei Steine, dann ist der Turm fertig.“ Abzählbare Mengen kann das Kind selbst verfolgen.",
  "source": "Robertson, Ratai & Kanwisher (2016) · Current Biology",
  "link": "elija.life/science/reduced-gabaergic-action-in-autism",
  "image": 3
 },
 {
  "id": 19,
  "headline": "Eine Sanduhr macht das Ende sichtbar, bevor es kommt.",
  "core": "Schnelle Wechsel lösen bei reduzierter Bremswirkung im Gehirn extreme Stressreaktionen aus. Was sich langsam ankündigt, lässt sich dagegen leichter ausrollen.",
  "tip": "Eine Sanduhr oder ein sichtbarer Countdown zeigt, wie viel Zeit noch bleibt. Das Kind sieht das Ende kommen und muss nicht plötzlich gestoppt werden.",
  "source": "Robertson, Ratai & Kanwisher (2016) · Current Biology",
  "link": "elija.life/science/reduced-gabaergic-action-in-autism",
  "image": 3
 },
 {
  "id": 20,
  "headline": "Erst ankommen, dann weiter: Nach einem Wechsel braucht es einen Moment Ruhe.",
  "core": "Das autistische Gehirn kann Reize und begonnene Handlungen schwer abbremsen. Auch nach einem gelungenen Wechsel wirkt die vorige Aktivität oft noch nach.",
  "tip": "Nach dem Ankommen (Kita, Zuhause, Auto) tut ein kurzer Moment Ruhe gut, bevor die nächste Aufgabe kommt. Ein paar Minuten Ankommen ohne Anforderung erleichtern den nächsten Schritt.",
  "source": "Robertson, Ratai & Kanwisher (2016) · Current Biology",
  "link": "elija.life/science/reduced-gabaergic-action-in-autism",
  "image": 3
 },
 {
  "id": 21,
  "headline": "Wenig Kraft über Wochen? Erschöpfung ernst nehmen und Anforderungen senken.",
  "core": "Autistischer Burnout entsteht, wenn die Erwartungen der Umwelt die Ressourcen des autistischen Gehirns dauerhaft übersteigen. Folgen sind lange Erschöpfung, Verlust erlernter Fähigkeiten und geringere Reiztoleranz.",
  "tip": "Wirkt ein Kind über Wochen erschöpft, hilft es, den Tag bewusst leichter zu machen: weniger Termine, mehr Ruhe-Karten, vertraute Aktivitäten. Erholung ist hier Vorsorge, nicht Faulheit.",
  "source": "Raymaker et al. (2020) · Autism in Adulthood",
  "link": "elija.life/science/autistic-burnout-raymaker",
  "image": 11
 },
 {
  "id": 22,
  "headline": "Reizempfindlicher als sonst? Oft ein Zeichen, dass die Reserven aufgebraucht sind.",
  "core": "Ein Kennzeichen des autistischen Burnouts ist eine drastisch reduzierte Reiztoleranz. Was sonst gut ging, wird plötzlich zu viel.",
  "tip": "Wenn Geräusche, Kleidung oder Menschen plötzlich schwerer auszuhalten sind: Reize reduzieren (Kopfhörer, ruhiger Raum) und den Tagesplan entschlacken, statt mehr Durchhalten zu verlangen.",
  "source": "Raymaker et al. (2020) · Autism in Adulthood",
  "link": "elija.life/science/autistic-burnout-raymaker",
  "image": 11
 },
 {
  "id": 23,
  "headline": "Anpassung kostet Kraft: Auch ein „guter Tag in der Schule“ kann erschöpfen.",
  "core": "Burnout entsteht, wenn die Anforderungen einer neurotypischen Welt die Ressourcen dauerhaft übersteigen. Sich ständig anzupassen verbraucht Energie, auch wenn es von außen gut aussieht.",
  "tip": "Nach Schule oder Kita hilft zuerst eine feste Erholungszeit – Hausaufgaben und Termine haben danach mehr Chancen. Eine feste Ruhezeit nach der Heimkehr schützt die Reserven.",
  "source": "Raymaker et al. (2020) · Autism in Adulthood",
  "link": "elija.life/science/autistic-burnout-raymaker",
  "image": 11
 },
 {
  "id": 24,
  "headline": "Fähigkeiten kommen meist zurück: Geduld und Entlastung sind der Weg.",
  "core": "Beim autistischen Burnout gehen hart erlernte Fähigkeiten schmerzhaft verloren. Die Studie beschreibt diesen Zustand als Folge dauerhafter Überlastung – nicht als bewusste Verweigerung.",
  "tip": "Verlorene Fähigkeiten dürfen ruhen, solange das Kind erschöpft ist – Üben hat Zeit, bis der Akku sich erholt hat. Erst Kraft aufbauen, dann behutsam wieder Schritte zutrauen.",
  "source": "Raymaker et al. (2020) · Autism in Adulthood",
  "link": "elija.life/science/autistic-burnout-raymaker",
  "image": 11
 },
 {
  "id": 25,
  "headline": "Lange Anweisungen verstopfen die Leitung: Eine Bitte, ein Schritt.",
  "core": "Das autistische Gehirn hat viele lokale Verbindungen („Landstraßen“) und weniger weitreichende Verbindungen („Autobahnen“). Komplexe Aufgaben verursachen dadurch erschöpfende neurologische Datenstaus.",
  "tip": "Statt „Zieh dich an, putz die Zähne und hol die Tasche“ lieber eine Bitte nach der anderen. Jede Bildkarte steht für genau einen Schritt.",
  "source": "Belmonte et al. (2004) · The Journal of Neuroscience",
  "link": "elija.life/science/abnormal-development-brain-connectivity",
  "image": 17
 },
 {
  "id": 26,
  "headline": "Große Aufgaben in kleine Stücke teilen: Teilschritte entlasten das Gehirn.",
  "core": "Wegen weniger weitreichender Verbindungen werden komplexe Aufgaben schnell zum Datenstau. Kleine, klar getrennte Schritte verringern diese Last.",
  "tip": "Aufgaben wie „Zimmer aufräumen“ in sichtbare Teilschritte zerlegen: erst Autos in die Kiste, dann Bücher ins Regal. Jeder erledigte Schritt darf abgehakt werden.",
  "source": "Belmonte et al. (2004) · The Journal of Neuroscience",
  "link": "elija.life/science/abnormal-development-brain-connectivity",
  "image": 17
 },
 {
  "id": 27,
  "headline": "Gleichzeitig hören und tun ist schwer: Erst zeigen, dann sprechen.",
  "core": "Die Verbindung weit entfernter Hirnregionen ist bei Autismus erschwert. Wenn mehrere Kanäle gleichzeitig verarbeitet werden müssen, staut sich die Information.",
  "tip": "Beim Erklären einer neuen Tätigkeit hilft ein Kanal nach dem anderen: erst ruhig vormachen und zeigen, danach kurz mit wenigen Worten benennen – oder einfach die Bildkarte für sich sprechen lassen.",
  "source": "Belmonte et al. (2004) · The Journal of Neuroscience",
  "link": "elija.life/science/abnormal-development-brain-connectivity",
  "image": 17
 },
 {
  "id": 28,
  "headline": "Müde nach dem Denken: Auch geistige Arbeit braucht eingeplante Pausen.",
  "core": "Datenstaus im Gehirn bei komplexen Aufgaben sind laut der Studie extrem erschöpfend. Denken kann für autistische Kinder körperlich anstrengend sein.",
  "tip": "Nach Hausaufgaben oder Lernzeit eine echte Pause einplanen – am besten etwas Ruhiges oder Bewegung ohne neue Anforderungen.",
  "source": "Belmonte et al. (2004) · The Journal of Neuroscience",
  "link": "elija.life/science/abnormal-development-brain-connectivity",
  "image": 17
 },
 {
  "id": 29,
  "headline": "Kein Filter im Kopf: Weniger Reize im Raum bedeuten mehr Kraft fürs Kind.",
  "core": "Ein überaktives Protein (mTOR) verhindert in der Kindheit den natürlichen Rückschnitt von Synapsen. Das Gehirn behält zu viele lokale Verbindungen, was die Belastung im Alltag erhöht.",
  "tip": "Ein aufgeräumter, ruhiger Raum ist echte Entlastung: wenig Deko an den Wänden, Spielzeug in Kisten, Fernseher aus, wenn er nicht gebraucht wird.",
  "source": "Tang et al. (2014) · Neuron",
  "link": "elija.life/science/mtor-dependent-macroautophagy-synaptic-pruning",
  "image": 4
 },
 {
  "id": 30,
  "headline": "Soziale Begegnungen sind Schwerstarbeit: Danach braucht es Rückzug.",
  "core": "Wegen des fehlenden Synapsen-Rückschnitts ist die kognitive Belastung im Alltag erhöht, und soziales Verhalten wird laut Studie extrem anstrengend.",
  "tip": "Nach Besuch, Geburtstag oder Spielgruppe ist Rückzug kein Unhöflichsein. Plane danach Zeit allein oder an einem ruhigen Ort ein.",
  "source": "Tang et al. (2014) · Neuron",
  "link": "elija.life/science/mtor-dependent-macroautophagy-synaptic-pruning",
  "image": 13
 },
 {
  "id": 31,
  "headline": "Ein Ort zum Auftanken: Eine feste ruhige Ecke gibt Sicherheit.",
  "core": "Bei autistischen Kindern ist die Reizlast durch zu viele lokale Verbindungen im Gehirn erhöht. Das Gehirn wird dadurch schneller überlastet.",
  "tip": "Richte eine feste Rückzugsecke ein, die jederzeit erlaubt ist – mit Decke, Kissen, vielleicht Kopfhörern. Sie steht auch als Karte im Plan.",
  "source": "Tang et al. (2014) · Neuron",
  "link": "elija.life/science/mtor-dependent-macroautophagy-synaptic-pruning",
  "image": 4
 },
 {
  "id": 32,
  "headline": "Weniger auf einmal: Einkaufen, Kino und Feste lieber kurz und gut geplant.",
  "core": "Das Gehirn verarbeitet durch fehlenden Rückschnitt mehr Verbindungen als nötig und ist schneller überlastet. Volle, laute Orte treffen es besonders.",
  "tip": "Belebte Orte zu ruhigen Zeiten besuchen, kurz halten und das Ende vorher festlegen. Eine Karte „Nach Hause“ im Plan gibt Halt.",
  "source": "Tang et al. (2014) · Neuron",
  "link": "elija.life/science/mtor-dependent-macroautophagy-synaptic-pruning",
  "image": 13
 },
 {
  "id": 33,
  "headline": "Klug und trotzdem überfordert beim Anziehen: Das ist Planungsarbeit, keine Faulheit.",
  "core": "Exekutive Dysfunktion erklärt, warum intelligente Kinder an Alltagsaufgaben wie dem Anziehen scheitern: Handlungen planen, Impulse steuern und flexibel umschalten fällt dem autistischen Gehirn schwer.",
  "tip": "Kleidung am Abend in der richtigen Reihenfolge bereitlegen – Unterhose oben, Jacke unten. So muss das Kind morgens nicht planen, nur nehmen.",
  "source": "Hill (2004) · Trends in Cognitive Sciences",
  "link": "elija.life/science/executive-dysfunction-in-autism",
  "image": 12
 },
 {
  "id": 34,
  "headline": "Wahl lassen, aber klein: Zwei Möglichkeiten statt einer offenen Frage.",
  "core": "Entscheidungen und flexibles Umschalten gehören zu den exekutiven Funktionen, die bei Autismus erschwert sind. Offene Fragen erzeugen viel Planungsaufwand.",
  "tip": "Statt „Was willst du anziehen?“ lieber zwei Bildkarten zeigen: „Rotes oder blaues Shirt?“ Das schenkt Mitbestimmung ohne Überforderung.",
  "source": "Hill (2004) · Trends in Cognitive Sciences",
  "link": "elija.life/science/executive-dysfunction-in-autism",
  "image": 17
 },
 {
  "id": 35,
  "headline": "Der Plan denkt mit: Sichtbare Schritte ersetzen das Merken.",
  "core": "Dem autistischen Gehirn fällt es schwer, Handlungen zu planen und zu ordnen, weil die Verbindungen zum Frontallappen, dem „Manager“ des Gehirns, nicht regulär ausgebildet sind.",
  "tip": "Häufige Abläufe (Morgenroutine, Schultasche packen) als Bildfolge sichtbar machen. Das Kind muss sich nichts merken – es schaut nach.",
  "source": "Hill (2004) · Trends in Cognitive Sciences",
  "link": "elija.life/science/executive-dysfunction-in-autism",
  "image": 12
 },
 {
  "id": 36,
  "headline": "Spontane Planänderung? Neu ordnen geht leichter mit Bildern als mit Worten.",
  "core": "Flexibles Umschalten auf neue Situationen ist für das autistische Gehirn eine der größten Herausforderungen der exekutiven Funktionen.",
  "tip": "Ändert sich etwas, gemeinsam die Karten umhängen: Was fällt weg, was kommt neu, was bleibt gleich? Das Kind sieht den neuen Ablauf, statt ihn sich vorstellen zu müssen.",
  "source": "Hill (2004) · Trends in Cognitive Sciences",
  "link": "elija.life/science/executive-dysfunction-in-autism",
  "image": 17
 },
 {
  "id": 37,
  "headline": "Laute Umgebung? Hintergrundgeräusche können wirklich wehtun.",
  "core": "Die Polyvagal-Theorie zeigt, warum autistische Menschen oft stark unter Hintergrundgeräuschen leiden: Der Filtermechanismus im Mittelohr, gekoppelt an das Beruhigungssystem, greift nicht richtig.",
  "tip": "Gehörschutz oder Kopfhörer sind kein Abschotten, sondern Hilfe. Radio und Fernseher im Hintergrund ausschalten, wenn das Kind sich konzentrieren oder essen soll.",
  "source": "Porges (2007) · Biological Psychology",
  "link": "elija.life/science/polyvagal-perspective-autism",
  "image": 5
 },
 {
  "id": 38,
  "headline": "Sicherheit kommt vor Lernen: Ein ruhiges Nervensystem kann zuhören.",
  "core": "Ein unbewusster Radar (Neurozeption) prüft ständig die Umgebung auf Gefahr. Fühlt sich das Nervensystem bedroht, schaltet das rationale Denken ab.",
  "tip": "Neues üben oder Regeln erklären klappt am besten in ruhigen Momenten. In Stress-Situationen zuerst für Sicherheit sorgen – Erklärungen kommen später.",
  "source": "Porges (2007) · Biological Psychology",
  "link": "elija.life/science/polyvagal-perspective-autism",
  "image": 5
 },
 {
  "id": 39,
  "headline": "Nach dem Sturm: Erst Ruhe, dann sprechen – ohne Schuld.",
  "core": "Ein Meltdown ist keine bewusste Entscheidung, sondern ein unkontrollierbarer biologischer Überlebensreflex des Nervensystems.",
  "tip": "Nach einem Meltdown helfen Stille, ein Getränk, eine Decke und verlässliche Nähe. Wenn das Kind wieder ganz bei sich ist, reicht oft ein kurzes, warmes: „Das war schwer. Jetzt ist es vorbei.“",
  "source": "Porges (2007) · Biological Psychology",
  "link": "elija.life/science/polyvagal-perspective-autism",
  "image": 5
 },
 {
  "id": 40,
  "headline": "Frühe Anzeichen erkennen: Rückzug ist besser als Durchhalten.",
  "core": "Fühlt sich das autistische Nervensystem durch Reizüberflutung oder unvorhersehbare Wechsel bedroht, schaltet es auf Überleben. Je früher Reize sinken, desto eher bleibt es ruhig.",
  "tip": "Unruhe, Ohren zuhalten oder Erstarren sind Warnzeichen. Dann lieber früh in eine ruhigere Umgebung wechseln, statt den Termin „noch schnell“ zu Ende zu bringen.",
  "source": "Porges (2007) · Biological Psychology",
  "link": "elija.life/science/polyvagal-perspective-autism",
  "image": 5
 },
 {
  "id": 41,
  "headline": "Missverständnisse gehen in beide Richtungen: Fragen statt deuten.",
  "core": "Das Doppelte Empathie-Problem beschreibt: Empathie ist keine Einbahnstraße. Neurotypische Eltern haben genauso viel Mühe, die innere Welt ihres autistischen Kindes zu verstehen, wie umgekehrt.",
  "tip": "Wenn ein Verhalten rätselhaft wirkt, lieber neugierig fragen oder beobachten, statt eine Absicht zu unterstellen. Oft hat das Kind einen guten, aber anderen Grund.",
  "source": "Milton (2012) · Disability & Society",
  "link": "elija.life/science/double-empathy-problem",
  "image": 16
 },
 {
  "id": 42,
  "headline": "Kein Blickkontakt heißt nicht kein Zuhören.",
  "core": "Laut Milton treffen bei autistischen und neurotypischen Menschen zwei verschiedene Wahrnehmungswelten aufeinander. Das führt zu ständigen Übertragungsfehlern.",
  "tip": "Viele autistische Kinder können deutlich besser zuhören, wenn sie keinen Blickkontakt halten müssen oder nebenher etwas in den Händen kneten und bewegen dürfen.",
  "source": "Milton (2012) · Disability & Society",
  "link": "elija.life/science/double-empathy-problem",
  "image": 16
 },
 {
  "id": 43,
  "headline": "Die Sprache des Kindes lernen: Gemeinsame Interessen öffnen Türen.",
  "core": "Das Doppelte Empathie-Problem zeigt, dass Verständigung von beiden Seiten Arbeit braucht – nicht nur vom autistischen Kind.",
  "tip": "Steig in die Welt des Kindes ein: Lieblingsthemen, Lieblingsfiguren, Lieblingssätze. Über ein gemeinsames Interesse entsteht Nähe ohne Druck.",
  "source": "Milton (2012) · Disability & Society",
  "link": "elija.life/science/double-empathy-problem",
  "image": 16
 },
 {
  "id": 44,
  "headline": "Klar sagen, was gemeint ist: Ironie und Andeutungen kommen oft nicht an.",
  "core": "Zwei unterschiedliche Wahrnehmungswelten führen laut der Studie zu ständigen Übertragungsfehlern. Was für Erwachsene selbstverständlich ist, kommt beim Kind anders an.",
  "tip": "Wörtlich und konkret sprechen: „Wir gehen um 15 Uhr“ statt „gleich mal“. Bei Großeltern und Babysittern diesen Hinweis ruhig mitgeben.",
  "source": "Milton (2012) · Disability & Society",
  "link": "elija.life/science/double-empathy-problem",
  "image": 16
 },
 {
  "id": 45,
  "headline": "„Ich bin nicht müde“ heißt nicht immer: Der Akku ist voll.",
  "core": "Interozeption ist die innere Tankanzeige des Körpers. Die Meta-Analyse zeigt eine Lücke zwischen tatsächlicher Erschöpfung und bewusster Wahrnehmung: Innere Körpersignale kommen im Bewusstsein oft erst verzögert an.",
  "tip": "Ruhezeiten fest einplanen, auch wenn das Kind sagt, es sei fit. Der Plan erinnert an die Pause, nicht das Gefühl.",
  "source": "Williams et al. (2023) · Journal of Autism and Developmental Disorders",
  "link": "elija.life/science/interoception-autism-williams",
  "image": 6
 },
 {
  "id": 46,
  "headline": "Toilettengang nach Plan: Viele Kinder spüren den Drang erst spät.",
  "core": "Interozeption umfasst die Wahrnehmung innerer Körpersignale. Sie arbeitet bei Autismus objektiv ungenau – Signale kommen oft zu spät an.",
  "tip": "Feste Toilettenzeiten im Tagesablauf helfen: nach dem Aufstehen, vor dem Rausgehen, nach dem Essen. So hängt es nicht vom rechtzeitigen Spüren ab.",
  "source": "Williams et al. (2023) · Journal of Autism and Developmental Disorders",
  "link": "elija.life/science/interoception-autism-williams",
  "image": 6
 },
 {
  "id": 47,
  "headline": "Hunger meldet sich leise: Feste Essenszeiten geben Struktur.",
  "core": "Die Meta-Analyse zeigt eine Lücke zwischen tatsächlicher Erschöpfung und bewusster Wahrnehmung: Innere Körpersignale kommen im Bewusstsein oft erst verzögert an. Hunger und Durst werden dadurch leicht übersehen.",
  "tip": "Mahlzeiten und Snacks zu festen Zeiten anbieten, auch ohne Hungermeldung. Eine Trinkflasche in Sichtweite erinnert ganz ohne Worte.",
  "source": "Williams et al. (2023) · Journal of Autism and Developmental Disorders",
  "link": "elija.life/science/interoception-autism-williams",
  "image": 6
 },
 {
  "id": 48,
  "headline": "Plötzlich kippt die Stimmung? Oft war der Tank schon länger leer.",
  "core": "Das Gehirn meldet bei ungenauer Interozeption fälschlich „Akku voll“, bis das System ohne Vorwarnung zusammenbricht.",
  "tip": "Nach einem Zusammenbruch zurückschauen: Wann gab es zuletzt Essen, Trinken, Pause? Ein kurzes Tagesprotokoll zeigt oft ein Muster.",
  "source": "Williams et al. (2023) · Journal of Autism and Developmental Disorders",
  "link": "elija.life/science/interoception-autism-williams",
  "image": 6
 },
 {
  "id": 49,
  "headline": "Alles ist lauter, heller, stärker: Die Welt des Kindes ist intensiv, nicht leer.",
  "core": "Die Intense World Theory zeigt: Lokale neuronale Schaltkreise im autistischen Gehirn sind hyper-reaktiv. Das Gehirn nimmt zu viel wahr, lernt zu schnell und fühlt zu stark.",
  "tip": "Starke Reaktionen auf Kleinigkeiten sind echt. Hilfreich ist es, Reize zu dosieren: gedämpftes Licht, leise Stimmen, wenig gleichzeitig.",
  "source": "Markram & Markram (2010) · Frontiers in Human Neuroscience",
  "link": "elija.life/science/intense-world-theory",
  "image": 13
 },
 {
  "id": 50,
  "headline": "Starke Gefühle brauchen sichere Orte: Freude und Angst sind oft riesig.",
  "core": "Das autistische Gehirn fühlt laut der Intense World Theory zu stark – es ist nicht gefühlsarm, sondern schmerzhaft intensiv.",
  "tip": "Auch große Freude kann überfordern. Bei Überraschungen, Geschenken und Festen lieber leise, vorhersehbar und mit Rückzugsmöglichkeit planen.",
  "source": "Markram & Markram (2010) · Frontiers in Human Neuroscience",
  "link": "elija.life/science/intense-world-theory",
  "image": 13
 },
 {
  "id": 51,
  "headline": "Schnell gelernt, schwer vergessen: Ein schlechtes Erlebnis wirkt lange nach.",
  "core": "Das autistische Gehirn ist hyper-plastisch und lernt zu schnell. Erlebnisse – gute wie schlechte – prägen sich stark ein.",
  "tip": "Wehrt sich ein Kind gegen einen Ort (Friseur, Arzt), lag dort vielleicht ein starkes Erlebnis. Behutsam neue, gute Erfahrungen sammeln, in kleinen Schritten.",
  "source": "Markram & Markram (2010) · Frontiers in Human Neuroscience",
  "link": "elija.life/science/intense-world-theory",
  "image": 13
 },
 {
  "id": 52,
  "headline": "Intensive Wahrnehmung ist auch eine Stärke: Details sieht das Kind zuerst.",
  "core": "Die Intense World Theory stellt klar: Das autistische Gehirn leidet an keinem Defizit, sondern nimmt intensiver wahr.",
  "tip": "Lass das Kind Details entdecken und benennen – etwa auf Spaziergängen oder beim Sortieren. Wertschätzung stärkt mehr als ständiges Korrigieren.",
  "source": "Markram & Markram (2010) · Frontiers in Human Neuroscience",
  "link": "elija.life/science/intense-world-theory",
  "image": 13
 },
 {
  "id": 53,
  "headline": "Nach Krankheit isst das Kind wieder weniger? Das ist bekannt und kein Rückschritt durch Erziehung.",
  "core": "Die Meta-Analyse beschreibt: Bei ARFID fallen Kinder nach einer einfachen Erkältung beim Essen oft stark zurück. Das ist kein Mäkeln und kein Erziehungsfehler.",
  "tip": "Nach Krankheit mit sicheren Lieblingsspeisen neu beginnen und ohne Druck Schritt für Schritt erweitern. Bei starkem Gewichtsverlust ärztlich abklären lassen.",
  "source": "Sader et al. (2025) · International Journal of Eating Disorders",
  "link": "elija.life/science/arfid-autism-co-occurrence-sader",
  "image": 9
 },
 {
  "id": 54,
  "headline": "Gleiches Essen jeden Tag ist oft Schutz vor Reizen.",
  "core": "Bei ARFID meidet das Gehirn Nahrung aus sensorischer Überlastung, mangelndem Hungergefühl oder Angst vor Schmerzen. ARFID tritt bei Autismus deutlich gehäuft auf.",
  "tip": "Das Lieblingsessen darf bleiben: Es gibt Sicherheit, auch wenn es jeden Tag dasselbe ist. Neue Speisen eher daneben stellen als darunter mischen – ansehen und riechen ist schon ein Schritt.",
  "source": "Sader et al. (2025) · International Journal of Eating Disorders",
  "link": "elija.life/science/arfid-autism-co-occurrence-sader",
  "image": 9
 },
 {
  "id": 55,
  "headline": "Am Tisch zählt Ruhe mehr als Probieren: Entspannte Mahlzeiten helfen.",
  "core": "ARFID ist eine anerkannte Essstörung, keine Laune. Sensorische Überlastung spielt eine große Rolle.",
  "tip": "Reize am Tisch senken: kein Fernseher, leise Gespräche, vertrauter Platz. Über Essen möglichst wenig reden, Lob für Probieren lieber ganz leise.",
  "source": "Sader et al. (2025) · International Journal of Eating Disorders",
  "link": "elija.life/science/arfid-autism-co-occurrence-sader",
  "image": 9
 },
 {
  "id": 56,
  "headline": "Wiederkehrende Bilder für Essen: Der Speiseplan macht Mahlzeiten vorhersehbar.",
  "core": "Angst und sensorische Überlastung können laut Studie zu starker Nahrungsvermeidung führen. Unvorhersehbarkeit kann diese Angst verstärken.",
  "tip": "Zeige mit Bildkarten, was es heute zu essen gibt – am besten mit mindestens einem sicheren Essen. Keine Überraschung auf dem Teller.",
  "source": "Sader et al. (2025) · International Journal of Eating Disorders",
  "link": "elija.life/science/arfid-autism-co-occurrence-sader",
  "image": 9
 },
 {
  "id": 57,
  "headline": "Stille Krafttankstellen (++): Warum monotropes Eintauchen den Akku aktiv auflädt.",
  "core": "Autistische Erholung funktioniert anders als neurotypische Pausen: Stillsitzen oder Smalltalk kosten Energie. Echtes Auftanken geschieht durch tiefes Eintauchen in ein geliebtes Spezialinteresse, Schaukeln oder rhythmische Musik – das Nervensystem schwingt zurück in die Balance.",
  "tip": "Feste Krafttankstellen gehören genauso verbindlich in den Tag wie Pflichten. 20 Minuten ungestörtes Bauen oder Schaukeln vor den Hausaufgaben füllen den Tank, statt Zeit zu „verlieren“.",
  "source": "Elija OS Gezeitenmodell",
  "link": "elija.life/energie",
  "image": 15
 },
 {
  "id": 58,
  "headline": "Versteckte Energiefresser (--): Warten und unklare Übergänge kosten oft mehr Kraft als die Aufgabe.",
  "core": "Nicht die Mathematik-Aufgabe leert den Akku am schnellsten, sondern die Reize drumherum: Das Summen der Neonröhre, das Gedränge an der Garderobe oder das unklare Warten im Flur belasten das Arbeitsgedächtnis dauerhaft im Hintergrund.",
  "tip": "Den Weg zur Aufgabe reizarm halten: Kopfhörer an der Garderobe aufsetzen, Schuhe vor dem großen Trubel anziehen und Wartezeiten durch einen klaren Mini-Schritt überbrücken.",
  "source": "Elija OS Gezeitenmodell",
  "link": "elija.life/energie",
  "image": 15
 },
 {
  "id": 59,
  "headline": "Die Tagesbilanz lesen: Ein Meltdown am Nachmittag liegt fast nie am letzten Tropfen.",
  "core": "Das Fass läuft nicht wegen der falschen Tasse beim Abendessen über. Der Wutanfall um 17 Uhr ist das Echo vieler kleiner Reizüberlastungen seit dem Morgen, die das Kind mit enormer Kraft ausgeglichen hat.",
  "tip": "Nach anstrengenden Schultagen die Anforderungen zu Hause deutlich senken: Ein verlässliches Safe Food, gedimmtes Licht und ein ruhiger Abend ohne spontane Ausflüge schenken neue Kraft.",
  "source": "Elija OS Gezeitenmodell",
  "link": "elija.life/energie",
  "image": 15
 },
 {
  "id": 60,
  "headline": "Bewegung als Ventil: Hüpfen, Schaukeln und Kneten leiten Reizüberflutung ab.",
  "core": "Stimming (wiederholte Bewegungen wie Flattern, Wippen oder Kneten) ist kein störendes Fehlverhalten, sondern wirksame Selbstregulation: Über Bewegung und Körpergefühl baut der Körper überschüssige Anspannung ab.",
  "tip": "Regulationsbewegungen willkommen heißen und sichere Räume dafür schaffen: Ein Trampolin im Zimmer, ein Knautschball in der Jackentasche oder eine Hängematte geben dem Nervensystem Halt.",
  "source": "Elija OS Gezeitenmodell",
  "link": "elija.life/energie",
  "image": 15
 },
 {
  "id": 61,
  "headline": "Wartezeiten sichtbar überbrücken: Warum „Gleich geht’s los“ für das Gehirn ein leeres Loch ist.",
  "core": "Ein abstraktes Zeitgefühl erfordert Planung und Vorausdenken im Stirnhirn. Fehlt diese Orientierung, erzeugt unklares Warten Ohnmacht und Anspannung, weil das Ende der Situation nicht greifbar ist.",
  "tip": "Wartezeit mit einer sichtbaren Zwischenstation füllen: Eine Sanduhr aufstellen, eine „Danach-Karte“ bereitlegen oder eine feste Beschäftigung („Noch 3 Seiten im Buch“) anbieten.",
  "source": "Hill (2004) · Trends in Cognitive Sciences",
  "link": "elija.life/science/executive-dysfunction-in-autism",
  "image": 12
 },
 {
  "id": 62,
  "headline": "Bildschirm ohne Tränen beenden: Spielrunden und Episoden sind stärkere Stoppsignale als die Uhr.",
  "core": "Im monotropen Fokus-Tunnel verschmilzt die Aufmerksamkeit komplett mit dem Geschehen. Wird das Kind mitten in einem Level oder einer Szene herausgerissen, erlebt das Nervensystem einen harten Abbruch.",
  "tip": "Das Ende an natürliche Meilensteine koppeln: „Wenn dieses Level geschafft ist“ oder „nach dieser Folge ist Schluss“. Fünf Minuten vorher ruhig ankündigen und die nächste Karte danebenlegen.",
  "source": "Murray, Lesser & Lawson (2005) · Autism",
  "link": "elija.life/science/attention-monotropism-autism",
  "image": 1
 },
 {
  "id": 63,
  "headline": "Berührung vorher ankündigen: Warum unerwartetes Eincremen oder Kämmen Alarm auslöst.",
  "core": "Überraschende Berührungen im Gesicht oder an den Haaren kann das unbewusste Alarmsystem des Körpers als Gefahr werten. Dann schaltet der Körper auf Abwehr (Fight-or-Flight), noch bevor das Kind nachdenken kann.",
  "tip": "Vor jeder Berührung auf Augenhöhe gehen und kurz ankündigen („Ich wasche jetzt deine linke Wange“) – oder das Kind selbst cremen und kämmen lassen, während man sanft begleitet.",
  "source": "Porges (2007) · Biological Psychology",
  "link": "elija.life/science/polyvagal-perspective-autism",
  "image": 5
 },
 {
  "id": 64,
  "headline": "Gleiche Worte für alle Begleiter: Wie dieselben Karten bei Oma und Opa Sicherheit schaffen.",
  "core": "Verständigung ist Arbeit von beiden Seiten: Autistische Kinder übersetzen ständig zwischen ihrer eigenen und der neurotypischen Art zu kommunizieren. Wechseln Großeltern oder Babysitter laufend die Begriffe, geht Orientierung verloren.",
  "tip": "Die wichtigsten Bildkarten und festen Schlüsselsätze an Verwandte weitergeben: Wenn alle denselben sichtbaren Ablauf nutzen, fühlt sich das Kind überall ein Stück mehr zu Hause.",
  "source": "Milton (2012) · Disability & Society",
  "link": "elija.life/science/double-empathy-problem",
  "image": 16
 },
 {
  "id": 65,
  "headline": "Spezialinteressen sind Kraftquellen: Sie dürfen fester Teil des Tages sein.",
  "core": "Monotropismus beschreibt: Das autistische Gehirn bündelt seine Aufmerksamkeit wie einen starken Laserstrahl auf ein einziges Interesse, statt sie breit zu streuen.",
  "tip": "Plane Zeit für das Lieblingsthema fest ein – als Erholung und Belohnung. Interessen lassen sich auch nutzen, um Neues zu erklären.",
  "source": "Murray, Lesser & Lawson (2005) · Autism",
  "link": "elija.life/science/attention-monotropism-autism",
  "image": 1
 },
 {
  "id": 66,
  "headline": "Eine Sache zur Zeit: Nebenbei-Fragen kommen oft nicht an.",
  "core": "Nach der Monotropismus-Theorie richtet das autistische Gehirn seine gesamten Ressourcen auf ein Interesse. Für Nebengeräusche bleibt wenig Aufmerksamkeit.",
  "tip": "Wichtige Dinge kommen besser an, wenn das Kind gerade frei ist und man sich ihm ganz zuwendet. Warten, bis die Aufmerksamkeit frei ist – oder ruhig eine Bildkarte zeigen.",
  "source": "Murray, Lesser & Lawson (2005) · Autism",
  "link": "elija.life/science/attention-monotropism-autism",
  "image": 1
 },
 {
  "id": 67,
  "headline": "Kein Empathiemangel, sondern andere Aufmerksamkeit.",
  "core": "Die Studie autistischer Forschender zeigt: Autismus beruht nicht auf einem Empathie-Defizit, sondern auf einer grundlegend anderen Verteilung von Aufmerksamkeit.",
  "tip": "Wenn das Kind auf jemanden nicht reagiert, ist es meist im Fokus, nicht desinteressiert. Diesen Satz an Großeltern und Lehrkräfte weiterzugeben, nimmt Druck raus.",
  "source": "Murray, Lesser & Lawson (2005) · Autism",
  "link": "elija.life/science/attention-monotropism-autism",
  "image": 1
 },
 {
  "id": 68,
  "headline": "Übergänge über das Interesse bauen: Die Lieblingsfigur geht mit.",
  "core": "Monotropismus erklärt, warum ein Wechsel aus dem Fokus so schwer ist: Die gesamte Aufmerksamkeit muss umgelenkt werden.",
  "tip": "Eine Brücke aus dem Interesse heraus hilft: Das Lieblingsauto fährt mit ins Bad oder die Figur „wartet“ auf dem Tisch, bis das Kind zurück ist.",
  "source": "Murray, Lesser & Lawson (2005) · Autism",
  "link": "elija.life/science/attention-monotropism-autism",
  "image": 1
 },
 {
  "id": 69,
  "headline": "Schlafprobleme sind oft biologisch: Die innere Uhr läuft anders.",
  "core": "Die Studie zeigt mit Körpersensoren: Innere Uhr und Melatonin-Produktion laufen bei Autismus oft asynchron zur Außenwelt. Schlafprobleme sind kein Erziehungsproblem.",
  "tip": "Feste Schlafenszeiten, gedämpftes Licht am Abend und ein gleiches Abendritual unterstützen die innere Uhr. Bei starken Problemen ärztlich beraten lassen.",
  "source": "Martinez-Cayuelas et al. (2023) · Journal of Autism and Developmental Disorders",
  "link": "elija.life/science/circadian-rhythms-sleep-autism-martinez",
  "image": 14
 },
 {
  "id": 70,
  "headline": "Schlechte Nacht, schwerer Tag: Nach wenig Schlaf den Tag leichter planen.",
  "core": "Wer nachts schlecht schläft, leidet laut Studie tagsüber deutlich stärker unter Verhaltensblockaden, verstärktem Stimming, Meltdowns und Ängsten.",
  "tip": "Nach einer unruhigen Nacht Termine streichen oder verschieben und mehr Pausen einbauen. Das beugt einem schweren Nachmittag vor.",
  "source": "Martinez-Cayuelas et al. (2023) · Journal of Autism and Developmental Disorders",
  "link": "elija.life/science/circadian-rhythms-sleep-autism-martinez",
  "image": 14
 },
 {
  "id": 71,
  "headline": "Abends gleich, morgens gleich: Rituale stellen die innere Uhr.",
  "core": "Die innere biologische Uhr läuft bei autistischen Kindern oft aus dem Takt. Regelmäßigkeit kann dem Körper Orientierung geben.",
  "tip": "Aufstehen und Zubettgehen möglichst zur gleichen Zeit, auch am Wochenende. Ein sichtbarer Abendplan macht das Ritual vorhersehbar.",
  "source": "Martinez-Cayuelas et al. (2023) · Journal of Autism and Developmental Disorders",
  "link": "elija.life/science/circadian-rhythms-sleep-autism-martinez",
  "image": 14
 },
 {
  "id": 72,
  "headline": "Mehr Stimming nach kurzer Nacht? Oft ist es Selbstregulation.",
  "core": "Schlechter Schlaf hängt laut Studie mit verstärktem Stimming am Tag zusammen. Der Körper versucht, sich selbst zu regulieren.",
  "tip": "Wippen, Summen oder Wedeln nach einer kurzen Nacht dürfen sein – so reguliert sich das Kind selbst. Ruhige Bewegungsangebote wie Schaukeln oder Hängematte können helfen.",
  "source": "Martinez-Cayuelas et al. (2023) · Journal of Autism and Developmental Disorders",
  "link": "elija.life/science/circadian-rhythms-sleep-autism-martinez",
  "image": 14
 },
 {
  "id": 73,
  "headline": "Filmsätze sind Sprache: Wiederholen ist ein Versuch, sich mitzuteilen.",
  "core": "Bei Gestalt-Sprachverarbeitung speichert das Gehirn ganze Phrasen inklusive Tonlage als Blöcke. Das Nachsprechen (Echolalie) ist kein Ungehorsam, sondern ein Versuch zu kommunizieren.",
  "tip": "Überlege, wann das Kind diesen Satz zuerst gehört hat – oft steckt darin eine Botschaft. Eine Antwort auf das Gefühl dahinter hilft mehr als Korrigieren.",
  "source": "Prizant (1983) · Journal of Speech and Hearing Disorders",
  "link": "elija.life/science/gestalt-language-processing-autism-prizant",
  "image": 2
 },
 {
  "id": 74,
  "headline": "Gleiche Sätze, gleiche Tonlage: So kommen Ansagen besser an.",
  "core": "Das autistische Gehirn speichert Phrasen als unzertrennliche Sound-Blöcke inklusive Tonlage. Wechselnde Formulierungen machen das Wiedererkennen schwer.",
  "tip": "Für wiederkehrende Situationen immer dieselben kurzen Sätze nutzen, z. B. „Jetzt Schuhe.“ Familie, Großeltern und Babysitter dürfen sie gleich übernehmen.",
  "source": "Prizant (1983) · Journal of Speech and Hearing Disorders",
  "link": "elija.life/science/gestalt-language-processing-autism-prizant",
  "image": 2
 },
 {
  "id": 75,
  "headline": "Kurz und bildlich: Ein Wort und ein Bild reichen oft.",
  "core": "Verbale Anweisungen prallen bei Gestalt-Sprachverarbeitung oft ab, weil Sätze nicht Wort für Wort, sondern als ganze Blöcke verarbeitet werden.",
  "tip": "Lange Sätze vermeiden. Ein Schlüsselwort plus Bildkarte („Jacke“) ist leichter zu verarbeiten als eine ausführliche Erklärung.",
  "source": "Prizant (1983) · Journal of Speech and Hearing Disorders",
  "link": "elija.life/science/gestalt-language-processing-autism-prizant",
  "image": 2
 },
 {
  "id": 76,
  "headline": "Talker und Bildkarten bauen Sprache auf, statt sie zu ersetzen.",
  "core": "Wer Sprache in ganzen Blöcken verarbeitet, kann mit unterstützenden Kommunikationsformen eigene Botschaften leichter zusammensetzen.",
  "tip": "Bildkarten und Talker gleichberechtigt neben dem Sprechen anbieten. Jede Mitteilung zählt – egal ob gesprochen, gezeigt oder getippt.",
  "source": "Prizant (1983) · Journal of Speech and Hearing Disorders",
  "link": "elija.life/science/gestalt-language-processing-autism-prizant",
  "image": 2
 },
 {
  "id": 77,
  "headline": "Druck raus, Kooperation rein: Einladen statt auffordern.",
  "core": "Bei extremer Anforderungsvermeidung lösen alltägliche Anforderungen im Gehirn einen massiven Kontrollverlust und eine panikartige Stressreaktion aus. Das Kind ist nicht frech oder respektlos.",
  "tip": "Indirekt formulieren hilft: „Ich frage mich, ob die Schuhe heute schnell anziehen…“ oder „Magst du mir zeigen, wie du das machst?“ statt „Zieh jetzt die Schuhe an.“",
  "source": "O'Nions et al. (2021) · Advances in Neurodevelopmental Disorders",
  "link": "elija.life/science/extreme-demand-avoidance-onions",
  "image": 8
 },
 {
  "id": 78,
  "headline": "Belohnen und Bestrafen helfen hier wenig: Sicherheit hilft mehr.",
  "core": "Die Studie zeigt: Traditionelle Erziehung mit Belohnung und Bestrafung sowie von außen erzwungene Routinen sind bei extremer Anforderungsvermeidung nicht das richtige Mittel.",
  "tip": "Statt Punktesystemen lieber Anforderungen reduzieren, Wahlmöglichkeiten geben und Vertrauen aufbauen. Weniger Kampf bedeutet oft mehr Mitmachen.",
  "source": "O'Nions et al. (2021) · Advances in Neurodevelopmental Disorders",
  "link": "elija.life/science/extreme-demand-avoidance-onions",
  "image": 8
 },
 {
  "id": 79,
  "headline": "Mitbestimmen lassen: Wer mitplant, fühlt weniger Druck.",
  "core": "Anforderungen lösen bei PDA vor allem durch das Gefühl von Kontrollverlust Panik aus. Mehr Kontrolle für das Kind senkt diesen Stress.",
  "tip": "Das Kind darf die Reihenfolge mancher Aufgaben selbst wählen oder Karten selbst in den Plan hängen. Mitbestimmung nimmt der Anforderung die Spitze.",
  "source": "O'Nions et al. (2021) · Advances in Neurodevelopmental Disorders",
  "link": "elija.life/science/extreme-demand-avoidance-onions",
  "image": 8
 },
 {
  "id": 80,
  "headline": "Gute und schlechte Tage gibt es: Anforderungen an die Tagesform anpassen.",
  "core": "Bei PDA führen Anforderungen zu einer panikartigen Stressreaktion. Ist das Nervensystem ohnehin belastet, sinkt die Toleranz zusätzlich.",
  "tip": "An schweren Tagen nur das Nötigste verlangen und alles andere verschieben. Das ist kein Nachgeben, sondern kluges Haushalten mit Kraft.",
  "source": "O'Nions et al. (2021) · Advances in Neurodevelopmental Disorders",
  "link": "elija.life/science/extreme-demand-avoidance-onions",
  "image": 8
 }
];
export const TOP100_PROMO: Top100Promo[] = [
 {
  "id": "E01",
  "headline": "Ist die Schere schon stumpf? Dein Laminiergerät darf in Rente gehen.",
  "paper": "Bildkarten drucken, ausschneiden, laminieren und mit Klettpunkten bekleben kostet Stunden. Wenn eine neue Routine nötig ist, geht der Bastelabend von vorn los.",
  "app": "Neue Aktivitäten legst du in Sekunden an – mit fertigen Symbolen, Bären-Bildern oder eigenen Fotos. Der Plan wächst mit deinem Kind mit, ganz ohne Papiermüll.",
  "image": 17
 },
 {
  "id": "E02",
  "headline": "Wo ist die Socken-Karte hin? Digitale Karten gehen niemals verloren.",
  "paper": "Genau dann, wenn es morgens eilig ist, liegt die wichtige Karte unterm Sofa oder im Ranzen. Ohne das passende Bild gerät der ganze Übergang ins Wanken.",
  "app": "Alle Karten sind immer griffbereit auf Handy und Tablet. Keine Klettwand fällt von der Tür, keine Karte knickt um – jedes Bild ist zur richtigen Zeit am richtigen Platz.",
  "image": 18
 },
 {
  "id": "E03",
  "headline": "Nur das, was jetzt dran ist: Keine Reizüberflutung durch 30 Karten auf einmal.",
  "paper": "Eine ganze Tageswand voller Klettkarten überfordert das Auge. Statt Orientierung sieht das Kind eine riesige Wand aus Pflichten und schaltet innerlich ab.",
  "app": "Im Kinder-Modus zeigt Elija OS immer nur die aktuelle Aufgabe groß. Ein ruhiger Schritt nach dem anderen – ohne Stress wegen der nächsten Stunden.",
  "image": 18
 },
 {
  "id": "E04",
  "headline": "Der Plan ist der neutrale Bote: Du bleibst der sichere Hafen.",
  "paper": "Eltern müssen erinnern, bitten und wiederholen. Aufforderungen klingen schnell nach Druck, und das Kind geht in Abwehr oder Streit.",
  "app": "Nicht Mama oder Papa sagen an – das Tablet zeigt sachlich: „Jetzt kommt der Morgenkreis“. Du musst nicht antreiben, sondern kannst dein Kind liebevoll begleiten.",
  "image": 18
 },
 {
  "id": "E05",
  "headline": "Fertig ist fertig: Sichtbare Häkchen ohne endlose Diskussionen.",
  "paper": "Wann ist die Hausaufgabe wirklich vorbei? Ohne klares Ende fühlt sich Lernen endlos an – und Verweigerung liegt nahe.",
  "app": "Ein Tipp hakt die Karte ab und sie verschwindet. Der Fortschritt ist sofort sichtbar, das Durchhalten wird gewürdigt und der Plan geht direkt zur Pause weiter.",
  "image": 20
 },
 {
  "id": "E06",
  "headline": "Große Aufgaben, kleine Schritte: Routinen, die sich von selbst aufklappen.",
  "paper": "„Anziehen“ auf einer Karte ist zu abstrakt. Hängt man aber sechs Einzelkarten auf, ist die Tafel voll und der Überblick verloren.",
  "app": "Eine Routine öffnet sich in ihre Teilschritte: Unterhose, Socken, Hose, Pullover. Ist der letzte Schritt erledigt, schließt sie sich und der Tag geht weiter.",
  "image": 17
 },
 {
  "id": "E07",
  "headline": "Ein „Nein“ darf sein: Sanft ablehnen, ohne dass der Tag explodiert.",
  "paper": "Möchte das Kind eine Papierkarte gerade nicht, gibt es keinen sauberen Ausweg: Entweder wird durchgezogen oder die Karte wütend abgerissen – beides führt schnell zum Streit.",
  "app": "Das Kind kann eine Karte sanft ablehnen. Der Plan bleibt ruhig, bietet eine Alternative an und du entscheidest in Ruhe, wie es weitergeht.",
  "image": 19
 },
 {
  "id": "E08",
  "headline": "Ich möchte … – aber nicht jetzt: Wünsche festhalten statt vertrösten.",
  "paper": "Ein Wunsch nach einer Brezel im falschen Moment führt zu Tränen, weil „später“ für viele autistische Kinder wie „nie“ klingt.",
  "app": "Ein Tipp legt den Wunsch sichtbar in die Sanduhr oder in den Kalender. Das Kind sieht: „Mein Wunsch wurde gehört und hat einen festen Platz.“",
  "image": 20
 },
 {
  "id": "E09",
  "headline": "Eine Stimme für jeden Moment: Der integrierte Talker für unterwegs.",
  "paper": "Kommunikationstafeln sind groß und liegen oft im Auto, wenn man im Wartezimmer sitzt und das Kind sich mitteilen möchte.",
  "app": "Der Talker ist direkt im Tagesplan dabei. Mit großen Bildkacheln spricht das Tablet klare Sätze („Ich brauche eine Pause“, „Es ist mir zu laut“) – sofort verständlich für alle.",
  "image": 19
 },
 {
  "id": "E10",
  "headline": "Trösten aus der Ferne: Sanfte Sprachnachrichten direkt auf das Kinder-Tablet.",
  "paper": "Bekommt das Kind im Hort Heimweh, können Eltern aus der Ferne kaum beruhigen, ohne den Ablauf zu stören.",
  "app": "Du sprichst eine kurze Sprachnachricht ins Handy („Ich hole dich nach dem Obstessen ab“). Auf dem Kinder-Tablet meldet sich der Bär und spielt deine Stimme ruhig ab.",
  "image": 18
 },
 {
  "id": "E11",
  "headline": "Der Akku-Blick: Sehen, wie viel Energie nach dem Ausflug noch übrig ist.",
  "paper": "Papierkarten wissen nicht, wie anstrengend ein Ort war. Nach dem Schwimmbad steht oft noch Einkaufen an – und der Abend kippt.",
  "app": "Elija OS zeigt für jede Aktivität, ob sie Kraft gibt oder kostet. So siehst du auf einen Blick, wann nach einem großen Ausflug Ruhe dran ist.",
  "image": 15
 },
 {
  "id": "E12",
  "headline": "Plan geändert? Kein Drama: Der Tag ordnet sich mit einem Klick neu.",
  "paper": "Wenn es plötzlich regnet, passt die geklettete Kette nicht mehr. Das Abreißen und Umsortieren vor den Augen des Kindes verunsichert.",
  "app": "Du änderst den Plan auf dem Handy – das Kinder-Tablet übernimmt die neue Reihenfolge ohne Hektik. Das Kind sieht sofort den neuen, verlässlichen Ablauf.",
  "image": 18
 },
 {
  "id": "E13",
  "headline": "Eure Bilder, eure Welt: Echte Fotos vom eigenen Spielzeug einbinden.",
  "paper": "Standardsymbole treffen oft nicht das geliebte Lieblingsauto oder die eigene Kuscheldecke. Fremde Bilder erschweren das Wiedererkennen.",
  "app": "Mach ein Foto mit dem Handy und gib es der Karte. Das Kind sieht genau sein eigenes Zimmer und seine vertraute Welt.",
  "image": 17
 },
 {
  "id": "E14",
  "headline": "Essen ohne Kampf: Vertraute Safe Foods fest im Tagesplan verankern.",
  "paper": "Am Esstisch entstehen schnell Konflikte um Konsistenzen und Portionen. Viele Worte verstärken den Stress.",
  "app": "Mahlzeiten und Safe Foods stehen als Bilder im Plan. Das Kind tippt an, was es gegessen hat – ohne Erwartungsdruck und ohne Rechtfertigung.",
  "image": 9
 },
 {
  "id": "E15",
  "headline": "Logbuch in Sekunden: Fieber, Mahlzeiten und Schlaf sauber dokumentiert.",
  "paper": "Notizzettel über Medikamente, Trinkmengen und Stimmung gehen verloren oder fehlen, wenn die Kinderärztin danach fragt.",
  "app": "Ein kurzer Tipp hält Zeit und Details fest. Beim nächsten Arzttermin hast du den Verlauf der letzten Wochen sofort zur Hand.",
  "image": 18
 },
 {
  "id": "E16",
  "headline": "Gute Tage wiederholen: Was einmal geklappt hat, wird zur Routine.",
  "paper": "Einen gelungenen Tagesablauf aus Klettkarten muss man jeden Abend neu zusammenpuzzeln – oder er geht verloren.",
  "app": "Speichere einen guten Vormittag als Vorlage. Mit einem Klick liegt die bewährte Struktur für jeden Montag wieder bereit.",
  "image": 18
 },
 {
  "id": "E17",
  "headline": "Alle sehen denselben Plan: Eltern, Großeltern und Schule an einem Strang.",
  "paper": "Wer das Kind betreut, muss lange mündliche Einweisungen behalten. Missverständnisse bei Oma oder in der Schule führen schnell zu Überforderung.",
  "app": "Großeltern und Begleiter sehen auf ihrem Gerät denselben aktuellen Schritt und die nächsten Karten. Alle sprechen dieselbe Bildsprache.",
  "image": 16
 },
 {
  "id": "E18",
  "headline": "Der Bär denkt mit – aber eure Daten bleiben privat in eurer Familie.",
  "paper": "Viele Apps blenden hektische Animationen ein oder übertragen sensible Familiendaten ungeschützt an fremde KI-Server.",
  "app": "Elija OS läuft auf Servern in Deutschland. Und unsere KI-Hilfe kennt niemals echte Namen: Sie liest nur „Sohn“, „Mutter“ oder „Vater“ – eure Privatsphäre bleibt geschützt.",
  "image": 18
 },
 {
  "id": "E19",
  "headline": "Kein WLAN? Kein Problem: Der Tagesplan läuft auch offline im Tunnel.",
  "paper": "Viele Apps laden im Funkloch nicht – genau dann, wenn im Auto oder Zug Orientierung am wichtigsten ist.",
  "app": "Einmal geöffnet, läuft der Kinder-Modus auch offline weiter. Karten, Bilder und Töne bleiben verfügbar, egal wo ihr seid.",
  "image": 21
 },
 {
  "id": "E20",
  "headline": "Gute Nacht, ohne neue Fragen: Der Nachtmodus bringt Ruhe ins Zimmer.",
  "paper": "Abends wird die Klettwand für morgen umgebaut – während das Kind zusieht und neue Fragen zum nächsten Tag stellt.",
  "app": "Mit der Schlafenszeit-Karte wird das Tablet still. Keine Fragen nach dem „Danach“, keine bunten Knöpfe – nur Ruhe bis zum Morgen.",
  "image": 22
 }
];
export const TOP100_ACTIVITIES: Top100Activity[] = [
 {
  "nr": 1,
  "title": "Aufstehen",
  "key": "aufstehen-morgen",
  "card": "71"
 },
 {
  "nr": 2,
  "title": "Schlafanzug ausziehen",
  "key": "schlafanzug-ausziehen",
  "card": "33"
 },
 {
  "nr": 3,
  "title": "Anziehen",
  "key": "anziehen",
  "card": "E06"
 },
 {
  "nr": 4,
  "title": "Kleidung rauslegen",
  "key": "kleidung-rauslegen",
  "card": "E01"
 },
 {
  "nr": 5,
  "title": "Klo",
  "key": "toilette",
  "card": "46"
 },
 {
  "nr": 6,
  "title": "Hände waschen",
  "key": "wash-hands",
  "card": "27"
 },
 {
  "nr": 7,
  "title": "Gesicht waschen",
  "key": "gesicht-waschen",
  "card": "63"
 },
 {
  "nr": 8,
  "title": "Zähne putzen",
  "key": "brush-teeth",
  "card": "4"
 },
 {
  "nr": 9,
  "title": "Haare kämmen",
  "key": "haare-kaemmen",
  "card": "8"
 },
 {
  "nr": 10,
  "title": "Schuhe anziehen",
  "key": "schuhe-anziehen",
  "card": "E02"
 },
 {
  "nr": 11,
  "title": "Jacke anziehen",
  "key": "jacke-anziehen",
  "card": "75"
 },
 {
  "nr": 12,
  "title": "Mütze und Handschuhe",
  "key": "muetze-und-handschuhe",
  "card": "34"
 },
 {
  "nr": 13,
  "title": "Frühstück",
  "key": "fruhstuck",
  "card": "9"
 },
 {
  "nr": 14,
  "title": "Brotzeitbox einpacken",
  "key": "brotdose-einpacken",
  "card": "54"
 },
 {
  "nr": 15,
  "title": "Schultasche packen",
  "key": "schultasche-packen",
  "card": "E03"
 },
 {
  "nr": 16,
  "title": "Trinkflasche füllen",
  "key": "trinkflasche-fuellen",
  "card": "15"
 },
 {
  "nr": 17,
  "title": "Schulweg",
  "key": "schulweg",
  "card": "13"
 },
 {
  "nr": 18,
  "title": "Bus zur Schule",
  "key": "bus-zur-schule",
  "card": "37"
 },
 {
  "nr": 19,
  "title": "Schule",
  "key": "schule",
  "card": "E16"
 },
 {
  "nr": 20,
  "title": "Morgenkreis",
  "key": "morgenkreis",
  "card": "E04"
 },
 {
  "nr": 21,
  "title": "Pause auf dem Schulhof",
  "key": "pause-auf-dem-schulhof",
  "card": "58"
 },
 {
  "nr": 22,
  "title": "Sportunterricht",
  "key": "sportunterricht",
  "card": "E07"
 },
 {
  "nr": 23,
  "title": "Abholen von der Schule",
  "key": "abholen-von-der-schule",
  "card": "20"
 },
 {
  "nr": 24,
  "title": "Hort",
  "key": "hort",
  "card": "E10"
 },
 {
  "nr": 25,
  "title": "Hausaufgaben",
  "key": "hausaufgaben",
  "card": "E05"
 },
 {
  "nr": 26,
  "title": "Lernpause",
  "key": "lernpause",
  "card": "28"
 },
 {
  "nr": 27,
  "title": "Lesen üben",
  "key": "lesen-ueben",
  "card": "2"
 },
 {
  "nr": 28,
  "title": "Rechnen üben",
  "key": "rechnen-ueben",
  "card": "25"
 },
 {
  "nr": 29,
  "title": "Schreiben üben",
  "key": "schreiben-ueben",
  "card": "38"
 },
 {
  "nr": 30,
  "title": "Mittagessen",
  "key": "mittagessen",
  "card": "E14"
 },
 {
  "nr": 31,
  "title": "Abendessen",
  "key": "abendessen",
  "card": "55"
 },
 {
  "nr": 32,
  "title": "Essen",
  "key": "food",
  "card": "47"
 },
 {
  "nr": 33,
  "title": "Trinken",
  "key": "drink",
  "card": "6"
 },
 {
  "nr": 34,
  "title": "Tisch decken",
  "key": "tisch-decken",
  "card": "12"
 },
 {
  "nr": 35,
  "title": "Tisch abräumen",
  "key": "tisch-abraeumen",
  "card": "35"
 },
 {
  "nr": 36,
  "title": "Kochen",
  "key": "kochen",
  "card": "56"
 },
 {
  "nr": 37,
  "title": "Backen",
  "key": "backen",
  "card": "79"
 },
 {
  "nr": 38,
  "title": "Supermarkt",
  "key": "supermarkt",
  "card": "32"
 },
 {
  "nr": 39,
  "title": "Einkaufen - zu Essen",
  "key": "einkaufen-essen",
  "card": "16"
 },
 {
  "nr": 40,
  "title": "Bäcker",
  "key": "baecker",
  "card": "E08"
 },
 {
  "nr": 41,
  "title": "Arzt",
  "key": "arzt",
  "card": "E12"
 },
 {
  "nr": 42,
  "title": "Zahnarzt",
  "key": "zahnarzt",
  "card": "51"
 },
 {
  "nr": 43,
  "title": "Augenarzt",
  "key": "augenarzt",
  "card": "14"
 },
 {
  "nr": 44,
  "title": "Haare schneiden",
  "key": "haare-schneiden",
  "card": "40"
 },
 {
  "nr": 45,
  "title": "Nägel schneiden",
  "key": "naegel-schneiden",
  "card": "68"
 },
 {
  "nr": 46,
  "title": "Medizin",
  "key": "medizin",
  "card": "E15"
 },
 {
  "nr": 47,
  "title": "Fieber messen",
  "key": "fieber-messen",
  "card": "53"
 },
 {
  "nr": 48,
  "title": "Pflaster",
  "key": "pflaster",
  "card": "39"
 },
 {
  "nr": 49,
  "title": "Nase putzen",
  "key": "nase-putzen",
  "card": "77"
 },
 {
  "nr": 50,
  "title": "Eincremen",
  "key": "eincremen",
  "card": "49"
 },
 {
  "nr": 51,
  "title": "Sonnencreme",
  "key": "sonnencreme",
  "card": "22"
 },
 {
  "nr": 52,
  "title": "Ergo",
  "key": "ergo",
  "card": "24"
 },
 {
  "nr": 53,
  "title": "Logo",
  "key": "logo",
  "card": "73"
 },
 {
  "nr": 54,
  "title": "Physiotherapie",
  "key": "physiotherapie",
  "card": "11"
 },
 {
  "nr": 55,
  "title": "Baden",
  "key": "baden",
  "card": "17"
 },
 {
  "nr": 56,
  "title": "Pyjama anziehen",
  "key": "pyjama-anziehen",
  "card": "10"
 },
 {
  "nr": 57,
  "title": "Vorlesen am Abend",
  "key": "vorlesen-am-abend",
  "card": "70"
 },
 {
  "nr": 58,
  "title": "Nachtlicht anmachen",
  "key": "nachtlicht-anmachen",
  "card": "69"
 },
 {
  "nr": 59,
  "title": "Schlafen im Bett",
  "key": "bett-schlafen-nacht",
  "card": "E20"
 },
 {
  "nr": 60,
  "title": "Zoo",
  "key": "zoo",
  "card": "36"
 },
 {
  "nr": 61,
  "title": "Kurze Pause",
  "key": "safe-space",
  "card": "48"
 },
 {
  "nr": 62,
  "title": "Ruhige Ecke",
  "key": "ruhige-ecke",
  "card": "31"
 },
 {
  "nr": 63,
  "title": "Kopfhörer aufsetzen",
  "key": "kopfhoerer-aufsetzen",
  "card": "29"
 },
 {
  "nr": 64,
  "title": "Tief atmen",
  "key": "tief-atmen",
  "card": "5"
 },
 {
  "nr": 65,
  "title": "Gewichtsdecke",
  "key": "gewichtsdecke",
  "card": "21"
 },
 {
  "nr": 66,
  "title": "Hängematte",
  "key": "haengematte",
  "card": "57"
 },
 {
  "nr": 67,
  "title": "Knautschball drücken",
  "key": "knautschball-druecken",
  "card": "60"
 },
 {
  "nr": 68,
  "title": "Kuscheln",
  "key": "kuscheln-kitzeln",
  "card": "50"
 },
 {
  "nr": 69,
  "title": "Massage",
  "key": "massage",
  "card": "45"
 },
 {
  "nr": 70,
  "title": "Lieblingsmusik",
  "key": "lieblingsmusik",
  "card": "43"
 },
 {
  "nr": 71,
  "title": "Warten",
  "key": "warten",
  "card": "E09"
 },
 {
  "nr": 72,
  "title": "Spielplatz",
  "key": "spielplatz",
  "card": "7"
 },
 {
  "nr": 73,
  "title": "Schaukeln",
  "key": "schaukeln",
  "card": "72"
 },
 {
  "nr": 74,
  "title": "Rutschen",
  "key": "rutschen",
  "card": "19"
 },
 {
  "nr": 75,
  "title": "Spazieren gehen",
  "key": "spaziergang",
  "card": "52"
 },
 {
  "nr": 76,
  "title": "Fahrrad fahren",
  "key": "fahrrad-fahren",
  "card": "61"
 },
 {
  "nr": 77,
  "title": "Ball spielen",
  "key": "ball-spielen",
  "card": "42"
 },
 {
  "nr": 78,
  "title": "Trampolinhalle",
  "key": "trampolinhalle",
  "card": "59"
 },
 {
  "nr": 79,
  "title": "Schwimmbad",
  "key": "schwimmbad",
  "card": "E11"
 },
 {
  "nr": 80,
  "title": "Spielen im Garten",
  "key": "garden",
  "card": "23"
 },
 {
  "nr": 81,
  "title": "Malen",
  "key": "malen",
  "card": "1"
 },
 {
  "nr": 82,
  "title": "Lego bauen",
  "key": "lego-bauen",
  "card": "18"
 },
 {
  "nr": 83,
  "title": "ein Puzzle machen",
  "key": "ein-puzzle-machen",
  "card": "3"
 },
 {
  "nr": 84,
  "title": "Buch lesen",
  "key": "buch-lesen",
  "card": "65"
 },
 {
  "nr": 85,
  "title": "Knete spielen",
  "key": "knete-spielen",
  "card": "66"
 },
 {
  "nr": 86,
  "title": "Brettspiel",
  "key": "brettspiel",
  "card": "41"
 },
 {
  "nr": 87,
  "title": "Spielen im Kinderzimmer",
  "key": "spielzeit-kinderzimmer",
  "card": "E13"
 },
 {
  "nr": 88,
  "title": "Fernsehen",
  "key": "fernsehen",
  "card": "67"
 },
 {
  "nr": 89,
  "title": "iPad Zeit",
  "key": "ipad-zeit",
  "card": "76"
 },
 {
  "nr": 90,
  "title": "Bildschirm aus",
  "key": "bildschirm-aus",
  "card": "62"
 },
 {
  "nr": 91,
  "title": "Zimmer aufräumen",
  "key": "zimmer-aufraeumen",
  "card": "26"
 },
 {
  "nr": 92,
  "title": "Spielzeug wegräumen",
  "key": "spielzeug-wegraeumen",
  "card": "E18"
 },
 {
  "nr": 93,
  "title": "Auto fahren",
  "key": "car-ride",
  "card": "E19"
 },
 {
  "nr": 94,
  "title": "Zug fahren",
  "key": "zug-fahren",
  "card": "74"
 },
 {
  "nr": 95,
  "title": "Oma & Opa besuchen",
  "key": "baba-dido-besuchen-2",
  "card": "E17"
 },
 {
  "nr": 96,
  "title": "Freund treffen",
  "key": "freund-treffen",
  "card": "30"
 },
 {
  "nr": 97,
  "title": "Besuch",
  "key": "besuch",
  "card": "78"
 },
 {
  "nr": 98,
  "title": "Geburtstags-Party",
  "key": "geburtstags-party",
  "card": "80"
 },
 {
  "nr": 99,
  "title": "Babysitter kommt",
  "key": "babysitter-kommt",
  "card": "64"
 },
 {
  "nr": 100,
  "title": "Verabschieden",
  "key": "verabschieden",
  "card": "44"
 }
];

/** Table-of-contents groups (activity number ranges, inclusive). */
export const TOP100_GROUPS: { title: string; from: number; to: number }[] = [
  { title: "Morgen & Anziehen", from: 1, to: 16 },
  { title: "Schule & Lernen", from: 17, to: 29 },
  { title: "Essen & Einkaufen", from: 30, to: 40 },
  { title: "Gesundheit & Pflege", from: 41, to: 55 },
  { title: "Abend & Nacht", from: 56, to: 59 },
  { title: "Ruhe, Bewegung & Ausflüge", from: 60, to: 80 },
  { title: "Spielen & Zuhause", from: 81, to: 92 },
  { title: "Unterwegs & Menschen", from: 93, to: 100 },
];

export type Top100Card = { kind: "knowledge"; card: Top100Knowledge } | { kind: "promo"; card: Top100Promo };
export function top100CardFor(a: Top100Activity): Top100Card {
  if (a.card.startsWith("E")) {
    const card = TOP100_PROMO.find((p) => p.id === a.card);
    if (!card) throw new Error(`top100-missing-promo:${a.card}`);
    return { kind: "promo", card };
  }
  const card = TOP100_KNOWLEDGE.find((k) => k.id === Number(a.card));
  if (!card) throw new Error(`top100-missing-card:${a.card}`);
  return { kind: "knowledge", card };
}

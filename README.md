# Impcraft · Landingpage (v0.3.1)

Spieler-Startseite als Vollbild-Overlay (Deutsch und Englisch) für Foundry VTT V13/V14 mit dnd5e 6.x.
Liest Campaign-Codex-Einträge (NSC, Orte, Regionen, Fraktionen, Quests) und die Charakterbögen.

## Installation
1. In Foundry unter **Add-on-Module → Modul installieren** diese Manifest-URL eintragen:
   `https://github.com/impcraft-vtt/impcraft-landingpage/releases/latest/download/module.json`
2. Das Modul in der Welt aktivieren. Updates kommen danach automatisch über Foundry.
3. Empfohlen: Campaign Codex (abgeglichen mit Quellcode 7.0.22b). Calendaria ist **noch nicht** angebunden.

## Öffnen
- **Shift+L** öffnet und schließt das Overlay (Tastenbelegung änderbar).
- Szenensteuerung → Token-Werkzeuge → Buch-Symbol.
- Spieler: Das Overlay öffnet sich beim Login automatisch (abschaltbar in der Verwaltung).
- SL: **„Für alle öffnen“** in der Topbar öffnet es bei allen verbundenen Spielern.
- Konsole/Makro: `game.modules.get("impcraft-landingpage").api.open("quests")`.

## Einrichtung (Seite „Verwaltung“, nur SL)
| Bereich | Was einstellen |
|---|---|
| Allgemein | Kampagnentitel, Großschreibung, Auto-Öffnen, sichtbare Menüpunkte |
| Start | Kapitel anlegen, aktuelles Kapitel, nächste Sitzung, Ingame-Datum (manuell) |
| Quellen | Gruppen-Actor (dnd5e „group“), Chronik-Ordner, Lore-Ordner, Stimmungsbild-Ordner |
| Sichtbarkeit | Andere Charaktere zeigen, Privatnotizen für SL lesbar, Schwellen für den Gesamtruf |
| Titel | Titel an Charaktere vergeben/entziehen (Spieler wählen den aktiven selbst) |

**„Neue Sitzung beginnen“** setzt den Stichtag für „Neu seit der letzten Sitzung“.

## Datenkonventionen
**Sichtbarkeit** (Codex-Einträge und Lore) läuft über die Journal-Berechtigung der Spieler:
- **Beobachter** = bekannt, wird vollständig angezeigt.
- **Eingeschränkt** = „gehört davon“: nur Name und Bild, ausgegraut.
- **Keine** = unsichtbar.

Als SL siehst du immer alles. Zum Prüfen oben rechts **„Ansicht: <Spieler>“** wählen, dann zeigt die Landingpage genau das, was dieser Spieler sieht (nur bei dir, wird nicht gespeichert).

**Chronik:** „Neue Sitzung“ öffnet direkt das Editor-Fenster (angelegt wird erst beim Speichern). „bearbeiten“ öffnet dasselbe Fenster mit Titel, Personen & Orte (nur für Spieler bekannte, Auswahlfenster mit Suche), Ingame-Datum, Kapitel, Beitragsbild (SL zusätzlich Chronist) und dem Text der Sitzung; Beitragsbilder kommen nur aus dem „Bildordner für die Chronik“ (Verwaltung › Datenquellen), auch für Spieler ohne Dateibrowser-Recht; Seiten, Bilder und Rechte weiterhin über „In Foundry öffnen“. Pro Sitzung ein Journal im Chronik-Ordner, angelegt über „Neue Sitzung“ auf der Chronikseite.
Sitzungsnummern laufen ohne Lücken nach Erstelldatum (archivierte zählen mit; nach dem Löschen werden Journal-Namen angepasst). Unter dem Titel steht automatisch „Aus dem Tagebuch von {name}, {klasse}“ bzw. die SL-Zeile (beides in Verwaltung › Allgemein). SL: Sitzungen archivieren (Umschalter „Archiv“) und im Archiv endgültig löschen. Der gewählte Chronist bekommt Besitzer-Rechte und schreibt den Entwurf. Erst „Freigeben“ macht ihn für alle sichtbar.

**Lore:** Unterordner des Lore-Ordners werden Kategorien. Die Art wird am Ordnernamen erkannt:
- Ordner mit „Gerücht“ im Namen bekommen Statusstempel (unbestätigt / bestätigt / widerlegt, per Klick durch den SL).
- „Handout“ zeigt Bild und Text.
- „Bestiar“ zeigt Kreaturen.
- Alles andere wird als normale Textliste gezeigt.

Jeder Lore-Eintrag ist ein normales Journal. Beim Lesen stehen alle sichtbaren Seiten untereinander in einem eigenen Textfeld mit Scrollbalken; rechts daneben bleibt das **Inhaltsverzeichnis** (Seitennamen) stehen, markiert die aktuelle Stelle und springt per Klick dorthin. Spieler sehen nur Seiten, die sie sehen dürfen – so lässt sich Lore seitenweise freigeben. Bild-Seiten erscheinen an ihrer Stelle im Text.

**Quests:** Status, Dringlichkeit, Ziele, Belohnungen und Auftraggeber kommen direkt aus den Codex-Questfeldern.
Unsichtbare Ziele (`visible: false`) bleiben verborgen.

**NSC-Haltung:** Aus den Codex-Widgets „Relationship Tracker Extended“ und „Relationship Tracker Scale“ (nur Einträge mit Auge an). Steht ein Charakter in beiden, gilt Extended. Umrechnung auf die 5 Stufen: Attitude-Modus direkt (−2…+2); Scale (−10…+10): ab ±2 freundlich/unfreundlich, ab ±6 hilfsbereit/feindselig; Zahlen-/Herzmodus: ab ±1 bzw. ±5. Das „Reputation Tracker“-Widget (ein Wert für den NSC insgesamt) wird nicht genutzt.

**Personen / Orte & Regionen:** Klick auf eine Karte öffnet eine Detailseite: Beschreibung aus dem Codex, Aussagen (SL-Notizen „als NSC“), Gerüchte/Aushänge und Gruppennotizen, die an den Eintrag geheftet sind; rechts Haltung zur Gruppe, Fraktionen (mit Codex-Label), Orte, Bekannte, Einrichtungen, Quests und Sitzungen aus der Chronik.

**Fraktionen:** Klick auf eine Karte öffnet die Detailseite: links Beschreibung, Gerüchte und Gruppennotizen; rechts Ruf der Gruppe, bekannte Mitglieder (mit Haltung zu dir), Orte, verbundene Fraktionen, Quests und Sitzungen.

**Fraktionsmitglieder:** NSC mit der Fraktion als Tag oder direkt verknüpft, dazu die Mitglieder des dnd5e-Fraktions-Actors (ohne Codex-Eintrag nur sichtbar, wenn Spieler den Actor sehen dürfen). Das Codex-„Label“ (ab 7.0.22, Rechtsklick auf ein Mitglied im Fraktionsbaum) erscheint als Rolle neben dem Namen.

**Ruf:** Aus dem dnd5e-Renown-Register je Fraktion. Der Gesamtruf ist der Mittelwert der aktiven Charaktere, angezeigt als Textstufe.

**Notizen:** Gruppen- und Privatnotizen liegen als Flags am jeweiligen Benutzer. Reiter: Gruppennotizen, **Aussagen** (SL trägt ein, was ein NSC gesagt hat, mit Name und Bild), **Gerüchte** (SL: Gerücht oder Aushang), Spielernotizen. Vor jeder Notiz steht das Bild des Verfassers (Charakterporträt bzw. Avatar; SL: Bild aus Verwaltung › Allgemein; Aussagen: NSC; Gerüchte/Aushänge: Symbol). Notizen haben hinten die Optionen Bearbeiten (Verfasser), Archivieren (Verfasser und SL; Reiter „Archiv“ mit Wiederherstellen) und – bei Spielernotizen – Freigeben (wird zur Gruppennotiz). „Anheften an“ ist ein Suchfeld mit Filtern (Sitzungen, Quests, Personen, Orte & Regionen, Fraktionen). Eigene Notizen lassen sich über „Bearbeiten“ im Editor-Fenster ändern (markiert als „bearbeitet“). Jede neue Notiz bekommt das aktuelle Ingame-Datum aus der Verwaltung (Startseite) mit.

## Bekannte Grenzen (ehrlich)
- **Nicht live getestet.** Syntax und Templates sind geprüft, aber nicht in einer laufenden Welt.
  Am ehesten hakt es bei: dnd5e-Datenpfaden (Passivwerte, Trefferwürfel), der Szenensteuerung unter V14 und Escape-Verhalten.
  Fehler bitte mit Konsolenausgabe (F12) melden.
- **Privatnotizen sind nicht geheim:** Wer die Konsole bedienen kann, kann User-Flags anderer lesen. Sie sind „privat“ im Sinne von nicht angezeigt, nicht verschlüsselt.
- **Ingame-Datum** kommt aus Foundrys eigenem Weltkalender (dnd5e: Systemeinstellungen → Kalender, z. B. Harptos). Das Feld in der Verwaltung überschreibt ihn nur, wenn es gefüllt ist. Calendaria selbst ist nicht direkt angebunden.
- „Neu“-Markierungen entstehen erst ab Installation: Der SL-Client stempelt beim Freigeben eines Eintrags. Ältere Freigaben gelten nicht als neu.
- Nur dnd5e. Andere Systeme bräuchten eine eigene `party.js`.

## Lizenzen
- **Code und eigene UI-Grafiken** (`assets/ui/*.svg`: Rahmen, Buttons, Leisten, Trenner, Schild, Sterne, Medaillons): © Impcraft, selbst gezeichnet.
- **Stimmungsbilder** (`assets/moods/`): KI-generiert (ChatGPT). Dürfen frei verwendet werden.
- Schrift **Spectral**: SIL Open Font License 1.1 (`assets/fonts/Spectral-OFL.txt`), lokal eingebunden, keine Anfrage an Google Fonts.
- Icon-Schrift **RPG Awesome** (https://github.com/nagoshiashumari/Rpg-Awesome): SIL Open Font License 1.1 (`assets/fonts/RPG-Awesome-OFL.txt`). Auch die Symbole in den Haltungs-Medaillons stammen daraus.

## Änderungen
- **0.3.1** – Englisch: Trefferzahl „x of y“ bei Personen und Fraktionen, Münz-Abkürzungen kommen aus dnd5e (pp/gp/sp/cp bzw. PM/GM/SM/KM) · Anheften-Liste öffnet sich auch beim erneuten Klicken ins Suchfeld.
- **0.3.0** – Mehrsprachig: Deutsch und Englisch (folgt der Foundry-Spracheinstellung). Alle Oberflächentexte, Meldungen, Einstellungen und Fenster übersetzt · Ingame-Datum im Format der Sprache · neue Chronik-Journals heißen „Sitzung N“ bzw. „Session N“ · Chronik-Zeilen (Bylines) haben je Sprache einen Standard, solange in der Verwaltung nichts eingetragen ist; Platzhalter {klasse} oder {class} · Lore-Ordner „Creature“ werden als Bestiarium erkannt.
- **0.2.2** – Live-Test-Fixes: Kampagnentitel wurde zu klein (Messung korrigiert) · Anheften-Liste bleibt im Kasten und liegt über den Notizen.
- **0.2.1** – Fraktionen mit eigener Detailseite wie Personen und Orte: Beschreibung aus Campaign Codex, Gesamtruf und Einzelruf, bekannte Mitglieder mit Rolle und Haltung, Orte, verbundene Fraktionen, Quests, Chronik, angeheftete Notizen und Gerüchte · NSC-Fraktionen werden aus allen Codex-Verknüpfungen erkannt · Chronik-Detail: „freigeben“ direkt am Eintrag, Zurück-Link heißt „Zurück zur Chronik“ · Anheften-Suche bleibt im Kasten · Kampagnentitel passt sich nach dem Laden der Schrift an · Editor-, Auswahl- und Bildfenster im Landingpage-Blau · Fraktionsbilder (Icons) überdecken das Ruf-Abzeichen nicht mehr.
- **0.2.0** – Umbenannt in `impcraft-landingpage` (Marke Impcraft, GitHub-Repo mit Manifest-URL) · alle UI-Grafiken neu und selbst gezeichnet als SVG (Rahmen mit unterbrochener Goldlinie, Buttons, HP-Leiste, Trenner, RK-Schild, Ziel-Sterne, Haltungs-Medaillons) · keine Adobe-Stock-Grafiken mehr. Hinweis: Einstellungen und Notizen aus `landingpage-hub` werden nicht übernommen; das alte Modul bitte deinstallieren.
- **0.1.44** – Letzter Stand als `landingpage-hub` (nur privat).

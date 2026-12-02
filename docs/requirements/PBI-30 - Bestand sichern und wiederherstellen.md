---
type: PBI
parent: "[[F-12 - Daten erhalten und selbstständig starten]]"
order: 47000
actors:
  - "[[ACT-01-Beirat]]"
  - "[[ACT-05-Obsidian]]"
release: "[[MVP - Beirat Support]]"
status: ""
started: ""
finished: ""
horizon: ""
start: ""
due: ""
risk: ""
priority: ""
assignee: ""
iteration: ""
entities:
  - "[[docs/entities/ENT-01 - Gemeinschaft]]"
  - "[[docs/entities/ENT-02 - Person und Rolle]]"
  - "[[docs/entities/ENT-03 - Thema]]"
  - "[[docs/entities/ENT-04 - Vorgang]]"
  - "[[docs/entities/ENT-05 - Termin]]"
  - "[[docs/entities/ENT-06 - Verlaufseintrag]]"
  - "[[docs/entities/ENT-07 - Quelle]]"
  - "[[docs/entities/ENT-08 - Dokument]]"
  - "[[docs/entities/ENT-09 - Entscheidungskarte]]"
  - "[[docs/entities/ENT-10 - Nachrichtenentwurf]]"
  - "[[docs/entities/ENT-11 - Versanddokumentation]]"
  - "[[docs/entities/ENT-12 - To-do]]"
  - "[[docs/entities/ENT-13 - Eskalation]]"
  - "[[docs/entities/ENT-14 - Übergabe]]"
  - "[[docs/entities/ENT-15 - Ausgabestand]]"
  - "[[docs/entities/ENT-16 - Beiratsbewertung]]"
business-rules:
  - "[[docs/business-rules/DF-10 - Vertraulichkeitsprüfung]]"
  - "[[docs/business-rules/DF-11 - Sachstand und Bewertung]]"
  - "[[docs/business-rules/DF-12 - Gemeinschaftstrennung]]"
  - "[[docs/business-rules/DF-13 - Historie und kontrollierte Entfernung]]"
decisions:
  - "[[docs/decisions/K-11 - Lokalen Obsidian-Kern ohne Konto und KI-Pflicht anbieten]]"
hypotheses:
  - "[[docs/hypothesis/H-08 - Der Pilot kann den Kernablauf selbstständig fortführen]]"
pages:
  - "[[docs/design/sitemap/VIEW-07 - Einstellungen und Einrichtung]]"
user-flows:
  - "[[docs/design/user-flows/FLOW-01 - Gesamtfluss des Beirats-MVP]]"
  - "[[docs/design/user-flows/FLOW-06 - Einrichten, Import und Datenerhalt]]"
---

# PBI-30 · Bestand sichern und wiederherstellen

**Planungsstand:** Konzeptentwurf · **Umfang:** MVP

## User Story

Als Beirat möchte ich meine vollständigen Daten sichern und in einem leeren Arbeitsbereich wiederherstellen, damit ich nach einem Verlust weiterarbeiten kann.

## Akzeptanzkriterien

1. Sicherung umfasst Fachnotizen, Originale und erforderliche Schemaangaben; sie ist klar von Empfängerexport getrennt.
2. Wiederherstellung erhält Referenzen und Originale; fehlende Bestandteile werden sichtbar.
3. Deaktivierung oder Deinstallation entfernt keine Fachnotizen; Akten bleiben ohne Plugin und ohne Obsidian direkt aus den normalen Notizdateien lesbar.

## Herkunft und Regeln

Alt FR-18; P G5; P NFR-3/4. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-11 - Nachricht und Original zuordnen]]

## Refinementgrenze

Fachlich prüfbarer Entwurf. Aufwand, technische Lösung und Umsetzungsfreigabe sind offen. Anwendbare Qualitätsanforderungen und offene Entscheidungen im [[02-MVP-PRD]] gehören zur Abnahme.

## Kommentare

- 01.12.2026 · Für die gebündelte Fortsetzung zugrunde gelegte Annahmen.
  - Im ersten Inkrement erstellt der Beirat unter Einstellungen › Sicherung nach Vorschau eine lokale Arbeitsbereichssicherung. Enthalten sind die sichtbaren Dateien des Arbeitsordners, ausgelagerte WEG-Manager-Notizen und ihre auflösbaren Originale.
  - Dateien und Pfade bleiben im ZIP erhalten. Ein Manifest hält Pfade, Prüfsummen und fehlende Originalverweise fest. Eine unvollständige Sicherung kann ausdrücklich gespeichert werden.
  - Die Sicherung ist von Empfängerpaketen getrennt und enthält weder den Obsidian-Konfigurationsordner noch den Papierkorb oder bereits erzeugte Pakete. Die Wiederherstellung in einen leeren Arbeitsbereich folgt als zweites Inkrement.

- 01.12.2026 · Umsetzung des ersten Inkrements.
  - Kriterium 1 ist umgesetzt. Der Vorschaudialog ermittelt den Arbeitsordner, ausgelagerte WEG-Manager-Notizen und zugehörige Originale. Unvollständige Sicherungen sind in Vorschau und Manifest erkennbar. Das Archiv schreibt die Dateien bytegenau unter nummerierte Archivpfade und hält ihre Vault-Pfade und Prüfsummen fest ([[DV-17 - Arbeitsbereichssicherung v1]]).
  - Die Auswahl beruht auf den Originalbytes der Markdown-Notizen. Vor dem Schreiben prüft das Plugin die Auswahl erneut und vergleicht die Hashwerte der für Originalverweise maßgeblichen Notizen.
  - Für Kriterium 2 folgt die Wiederherstellung in einen leeren Arbeitsbereich. Die Sicherung verändert vorhandene Fachnotizen und Originale nicht. Für Kriterium 3 bleiben die gepackten Markdown-Dateien mit gewöhnlichen Archivwerkzeugen lesbar.
  - Tests prüfen ursprüngliche Dateien, fehlende Originale, verschobene Fachnotizen, veraltete Cache-Einträge, ähnlich benannte Ordner und Abbruch bei zwischenzeitlicher Änderung. Der DOM-Test deckt Vorschau und ausdrückliches Speichern ab.

- 02.12.2026 · Annahmen für das Wiederherstellungs-Inkrement.
  - Unter Einstellungen › Sicherung wird das lokale ZIP ausgewählt und vor der Bestätigung vollständig geprüft. Der Ziel-Vault ist für die Wiederherstellung leer. Der Arbeitsordner wird wie in der Sicherung eingestellt.
  - Zur Wiederaufnahme dürfen bereits angelegte Dateien vorhanden sein, wenn Pfad und Prüfsumme passen. Vorhandene Dateien und Plugin-Einstellungen bleiben erhalten.

- 02.12.2026 · Umsetzung der Wiederherstellung.
  - Kriterium 2 ist umgesetzt. Die Vorschau zeigt Datum, Arbeitsordner, Dateianzahl und fehlende Originalverweise. Nach der Bestätigung werden Fachnotizen und Originale bytegenau an ihren ursprünglichen Vault-Pfaden angelegt. Eine neue Vorschau erkennt bereits vollständig wiederhergestellte Dateien ([[DV-17 - Arbeitsbereichssicherung v1]]).
  - Der Ziel-Vault wird vor dem Schreiben direkt geprüft. Abweichende Inhalte und Pfadkollisionen sperren die Wiederherstellung. Eine Zusammenführung verschiedener Datenbestände liegt außerhalb dieses Schnitts. Zu Kriterium 3 bleiben Notizen und Originale gewöhnliche Vault-Dateien im jeweiligen Format.
  - Unit-Tests prüfen die vollständige Archivprüfung, veränderte Zielbestände und die Wiederaufnahme nach einem Schreibfehler. DOM-Tests decken Dateiauswahl, Vorschau und Bestätigung ab. Ein Obsidian-E2E prüft den belegten Ziel-Vault und den bytegenauen Rücklauf einschließlich eines auflösbaren Originalverweises.

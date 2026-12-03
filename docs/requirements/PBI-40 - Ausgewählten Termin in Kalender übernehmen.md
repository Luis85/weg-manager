---
type: PBI
parent: "[[F-18 - Integrationen]]"
order: 64000
actors:
  - "[[ACT-01-Beirat]]"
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
  - "[[docs/entities/ENT-04 - Vorgang]]"
  - "[[docs/entities/ENT-05 - Termin]]"
  - "[[docs/entities/ENT-12 - To-do]]"
  - "[[docs/entities/ENT-15 - Ausgabestand]]"
business-rules:
  - "[[docs/business-rules/DF-03 - Terminbedeutung]]"
  - "[[docs/business-rules/DF-10 - Vertraulichkeitsprüfung]]"
  - "[[docs/business-rules/DF-11 - Sachstand und Bewertung]]"
  - "[[docs/business-rules/DF-12 - Gemeinschaftstrennung]]"
decisions:
  - "[[docs/decisions/K-11 - Lokalen Obsidian-Kern ohne Konto und KI-Pflicht anbieten]]"
hypotheses:
  - "[[docs/hypothesis/H-08 - Der Pilot kann den Kernablauf selbstständig fortführen]]"
  - "[[docs/hypothesis/H-11 - Der Nutzen führt zu erneuter Verwendung]]"
pages: []
user-flows: []
---

# PBI-40 · Ausgewählten Termin in Kalender übernehmen

**Planungsstand:** Konzeptentwurf · **Umfang:** Später

## User Story

Als Beirat möchte ich einen ausgewählten Termin bewusst in meinen Kalender übernehmen, damit ich ihn außerhalb der App wiederfinde.

## Akzeptanzkriterien

1. Pro Export wählt der Beirat am Vorgang Fälligkeit oder Wiedervorlage, am To-do dessen Fälligkeit. Die Ausgabe ist eine lokale ICS-Datei zum manuellen Import.
2. Ein Datum ohne Uhrzeit erscheint als Ganztagstermin. Die Vorschau zeigt Datum, Terminart und eine neutrale Kennung. Der Beirat kann einen eigenen Titelzusatz ergänzen. Interne Notizen und Anlagen bleiben im Vault.
3. Ein erneuter Export desselben Datumsfelds verwendet dieselbe Kalenderkennung. Änderungen am Datum erfordern eine erneute Prüfung. Der Vergleich mit einem bereits importierten Kalendereintrag erfolgt manuell.

## Herkunft und Regeln

Alt FR-15. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-09 - Termin und Wiedervorlage trennen]]

## Refinementgrenze

Der erste Schnitt erzeugt lokale Kalendermomentaufnahmen. Die mobile Übernahme wird separat geprüft.

## Kommentare

- 03.12.2026 · Entscheidungen des Produktverantwortlichen.
  - Einstieg am Vorgang oder To-do. Beim Vorgang kann der Beirat zwischen Fälligkeit und Wiedervorlage wählen, beim To-do steht dessen Fälligkeit zur Verfügung. Jede Übernahme umfasst einen Termin.
  - Das Plugin erzeugt eine lokale ICS-Datei für den manuellen Import. Ein gespeichertes Datum ohne Uhrzeit wird als Ganztagstermin übernommen. Die mobile Übernahme wird separat geprüft.
  - Die Vorschau enthält Datum, Terminart und eine neutrale Vorgangsnummer oder To-do-Kennung. Der Beirat kann den Titel bewusst ergänzen. Interne Notizen und Anlagen bleiben im Vault.
  - Wiederholte Exporte verwenden für dasselbe Datumsfeld dieselbe Kalenderkennung. Ein geändertes Datum wird erneut geprüft. Die Ansicht weist auf den manuellen Abgleich im Kalender hin.
- 03.12.2026 · Umsetzung. „Kalenderdatei vorbereiten“ steht beim Vorgang im Verlauf und am To-do mit Fälligkeit. Die Vorschau bindet den gewählten Tag, die Terminart und den angezeigten Titel. Der Export schreibt eine Datei nach [[DV-23 - Kalendermomentaufnahme v1]]. Unit-, DOM- und Obsidian-Tests prüfen die neutrale Ausgabe, die erneute Prüfung bei Änderungen und die stabile Kalenderkennung.

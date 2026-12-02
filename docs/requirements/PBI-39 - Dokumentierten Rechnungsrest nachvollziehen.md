---
type: PBI
parent: "[[F-17 - Rechnungen und Zahlungen führen]]"
order: 62000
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
  - "[[docs/entities/ENT-02 - Person und Rolle]]"
  - "[[docs/entities/ENT-05 - Termin]]"
  - "[[docs/entities/ENT-07 - Quelle]]"
  - "[[docs/entities/ENT-08 - Dokument]]"
  - "[[docs/entities/ENT-36 - Kostenbuchung]]"
  - "[[docs/entities/ENT-37 - Kontobewegung]]"
business-rules:
  - "[[docs/business-rules/DF-12 - Gemeinschaftstrennung]]"
  - "[[docs/business-rules/DF-13 - Historie und kontrollierte Entfernung]]"
  - "[[docs/business-rules/DF-18 - Rechnungsbasis und dokumentierter Rest]]"
  - "[[docs/business-rules/DF-19 - Zahlungsstatus und Korrektur]]"
  - "[[docs/business-rules/DF-20 - Abschläge ohne doppelte Anrechnung]]"
  - "[[docs/business-rules/DF-21 - Unklare Zuordnung und Sammelzahlungen]]"
decisions:
  - "[[docs/decisions/K-01 - Beirat als erster Produkteinstieg]]"
hypotheses:
  - "[[docs/hypothesis/H-01 - Beiratsfokus deckt den ersten Pilotbedarf]]"
pages: []
user-flows: []
---

# PBI-39 · Dokumentierten Rechnungsrest nachvollziehen

**Planungsstand:** Konzeptentwurf · **Umfang:** Später

## User Story

Als Beirat möchte ich Rechnungsbasis und zusätzliche Zahlungen getrennt sehen, damit ich keine Abschläge doppelt anrechne.

## Akzeptanzkriterien

1. Historischer Abnahmeanker: Schlussrechnung 500 EUR minus bereits angerechnete 100 EUR startet mit 400 EUR Rest; weitere 150 EUR ergeben 250 EUR.
2. Zahlungsstatus, Belegstatus und Prüfstand bleiben getrennt; unklare Zuordnung liefert keinen scheinbar verlässlichen Rest.
3. Ein Storno der Erfassung bleibt nachvollziehbar. Eine Überzahlung erscheint mit ihrem Betrag. Eine Sammelzahlung bleibt ein einzelner Klärungsfall für die betroffenen Rechnungen.
4. Nach einer berichtigten Rechnungsfassung bleiben die früheren Beurteilungen erhalten. Der neue Rest bleibt bis zur Einzelprüfung der bisherigen Zahlungen offen.

## Herkunft und Regeln

Alt FR-12/13/14. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-11 - Nachricht und Original zuordnen]]

## Refinementgrenze

Die erste Fassung dokumentiert Rechnungsstände und manuell gemeldete Zahlungen im Vorgang. Maßgeblich sind ENT-36 und ENT-37. Bankimport, Zahlungsaufträge und die Aufteilung von Sammelzahlungen gehören zu späteren Schritten.

## Business Rules

[[DF-18 - Rechnungsbasis und dokumentierter Rest]], [[DF-19 - Zahlungsstatus und Korrektur]], [[DF-20 - Abschläge ohne doppelte Anrechnung]], [[DF-21 - Unklare Zuordnung und Sammelzahlungen]].

## Kommentare

- 03.12.2026 · Entscheidungen des Produktverantwortlichen.
  - Der Beirat legt die Kostenbuchung direkt im Vorgang mit Lieferant und Rechnungsbeleg derselben Gemeinschaft an und dokumentiert dort die Kontobewegungen manuell.
  - Gesamtbetrag und auf der Rechnung berücksichtigte Abschläge werden getrennt erfasst. Der Rest bleibt „zu klären“, bis ein eindeutiger Zahlbetrag belegt ist. Bei 500 EUR Gesamtbetrag, 100 EUR angerechnetem Abschlag und ausdrücklich ausgewiesenen 400 EUR Zahlbetrag ergeben weitere gezahlte 150 EUR einen Rest von 250 EUR.
  - Eine korrigierte Rechnungsfassung erhält ihre eigene Grundlage. Frühere Fassungen und Prüfvermerke bleiben erhalten. Jede bisherige Zahlung wird für den neuen Stand als „zusätzlich“, „bereits enthalten“ oder „unklar“ beurteilt. Bis zur Klärung bleibt der neue Rest offen.
  - Eine Sammelzahlung wird einmal als Klärungsfall mit Bezug zu den betroffenen Rechnungen erfasst. Deren Reste bleiben bis zur belegten Zuordnung offen. Die Aufteilung gehört in einen späteren Schritt.
- 03.12.2026 · Umsetzung. „Vorgänge › Verlauf › Rechnungsrest prüfen“ zeigt die manuell dokumentierte Grundlage und die zugeordneten Bewegungen. Korrigierte Rechnungen und Bewegungskorrekturen bleiben über ihre Vorgänger nachvollziehbar. Unit- und DOM-Tests prüfen Beträge, Fassungswechsel, Storno sowie die gemeinschaftsbezogene Klärung von Sammelzahlungen. Der Obsidian-E2E erfasst die Schlussrechnung, meldet eine zusätzliche Zahlung und prüft deren Zuordnung nach einer Berichtigung. Die offenen Noteformate sind in [[DV-21 - Kostenbuchung v1]] und [[DV-22 - Kontobewegung v1]] dokumentiert.

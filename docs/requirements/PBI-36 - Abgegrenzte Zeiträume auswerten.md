---
type: PBI
parent: "[[F-15 - Auswertungen und Feedback vertiefen]]"
order: 57000
actors:
  - "[[ACT-01-Beirat]]"
  - "[[ACT-02-Verwaltung]]"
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
  - "[[docs/entities/ENT-06 - Verlaufseintrag]]"
  - "[[docs/entities/ENT-07 - Quelle]]"
business-rules:
  - "[[docs/business-rules/DF-08 - Quellenabdeckung]]"
  - "[[docs/business-rules/DF-14 - Kennzahlen]]"
decisions:
  - "[[docs/decisions/K-06 - Eskalation an Versand und Fristen ausrichten]]"
  - "[[docs/decisions/K-07 - Sachstand gezielt teilen und Bewertungen intern halten]]"
hypotheses:
  - "[[docs/hypothesis/H-01 - Beiratsfokus deckt den ersten Pilotbedarf]]"
  - "[[docs/hypothesis/H-11 - Der Nutzen führt zu erneuter Verwendung]]"
pages: []
user-flows: []
---

# PBI-36 · Abgegrenzte Zeiträume auswerten

**Planungsstand:** Konzeptentwurf · **Umfang:** Später

## User Story

Als Beirat möchte ich Antwort- und Erfüllungsdauer getrennt auswerten, damit ich Verzögerungen sachlich bespreche.

## Akzeptanzkriterien

1. Anfrage 01.11., Bestätigung 02.11. und sachliche Antwort 05.11. ergeben getrennt einen und vier Kalendertage.
2. Für eine Gemeinschaft zählen abgeschlossene Paare mit Enddatum im gewählten Zeitraum. Offene Fälle werden zum Ende des Zeitraums mit bekanntem Alter oder als zeitlich unbekannt gesondert angezeigt.
3. Zeitraum Angebot bis Beschluss wird Durchlaufzeit genannt. Einheit, Paare von Verlaufseinträgen, Zeitraum und Quelle beziehungsweise Quellenlücke sind sichtbar.
4. Eindeutige Paare werden automatisch gebildet. Bei mehreren Kandidaten bestätigt der Beirat das richtige Paar. Fehlende Geschehensdaten und Belege bleiben sichtbar.

## Herkunft und Regeln

P FR-V6; P G3; US-18; DF-14. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-12 - Verlauf nachvollziehen]]

## Refinementgrenze

Die erste Fassung wertet eine Gemeinschaft und einen gewählten Zeitraum aus. Sie dient der internen Bewertung; die Eigentümerausgabe folgt weiterhin O-07.

## Business Rules

[[DF-14 - Kennzahlen]].

## Kommentare

- 02.12.2026 · Entscheidungen des Produktverantwortlichen.
  - Eindeutige Paare aus belegten Verlaufsereignissen werden automatisch gebildet. Bei mehreren Kandidaten wählt der Beirat das Paar bewusst, etwa bei Angebot und Beschluss. Ohne belegte Ereignisse bleibt die Dauer unbekannt.
  - Abgeschlossene Paare zählen je Gemeinschaft nach dem Enddatum. Offene Fälle werden am letzten Tag des gewählten Zeitraums separat mit bekanntem Alter ausgewiesen.
- 02.12.2026 · Umsetzung. „Lage“ führt zur Zeitraumauswertung mit Gemeinschaft und Datumsgrenzen. Die Ansicht zeigt die getrennten Zeiträume mit Geschehensdaten und Belegen. Für Angebot und Beschluss wählt der Beirat belegte Verlaufsnotizen als Anfang und Ende. Die Auswertung und die vorübergehende Paarwahl bleiben in der internen Ansicht. Unit-, DOM- und Obsidian-Tests decken Zeitgrenzen, Quellenlücken, manuelle Zuordnung und offene Fälle ab.

---
type: PBI
parent: "[[F-15 - Auswertungen und Feedback vertiefen]]"
order: 58000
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
  - "[[docs/entities/ENT-17 - Produktfeedback]]"
business-rules:
  - "[[docs/business-rules/DF-10 - Vertraulichkeitsprüfung]]"
  - "[[docs/business-rules/DF-16 - Produktfeedback und externe Meldung]]"
decisions:
  - "[[docs/decisions/K-07 - Sachstand gezielt teilen und Bewertungen intern halten]]"
  - "[[docs/decisions/K-12 - Veröffentlichen vor dem Produktpilot]]"
hypotheses:
  - "[[docs/hypothesis/H-08 - Der Pilot kann den Kernablauf selbstständig fortführen]]"
  - "[[docs/hypothesis/H-11 - Der Nutzen führt zu erneuter Verwendung]]"
pages: []
user-flows: []
---

# PBI-37 · Konkretes Produktfeedback nachverfolgen

**Planungsstand:** Konzeptentwurf · **Umfang:** Später

## User Story

Als Pilotnutzer möchte ich Beobachtung, Erwartung und Auswirkung erfassen und später nachprüfen, damit Verbesserungen meinen Alltag treffen.

## Akzeptanzkriterien

1. In der Hilfe wird eine eigene lokale Notiz mit Ablauf, Beobachtung, Erwartung und Auswirkung erfasst.
2. Für die Weitergabe wird eine separat bearbeitete, bereinigte Fassung in der Vorschau ausdrücklich geprüft und dann kopiert. Ein Link kann eine tatsächlich extern eingereichte Meldung zuordnen.
3. Eine spätere Version und ihre erneute Beurteilung können an derselben Beobachtung ergänzt werden. Frühere Beurteilungen bleiben nachvollziehbar.

## Herkunft und Regeln

P Kernstory 6 und Abschnitt 10; US-16. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-32 - Ohne KI selbstständig beginnen]]

## Refinementgrenze

Die erste Fassung umfasst lokale Erfassung, Wiedervorlage über die vorhandene Notiz und die Vorbereitung einer manuellen Weitergabe.

## Business Rules

[[DF-16 - Produktfeedback und externe Meldung]].

## Kommentare

- 02.12.2026 · Entscheidungen des Produktverantwortlichen.
  - Die Hilfe erhält einen Einstieg zum Produktfeedback. Ablauf, Beobachtung, Erwartung und Auswirkung stehen in einer eigenen lokalen Notiz. Spätere Beurteilungen werden mit ihrer Produktversion an derselben Notiz ergänzt.
  - Für die externe Weitergabe erstellt der Beirat eine separat bearbeitbare, bereinigte Fassung, prüft die Vorschau ausdrücklich und kopiert erst dann. Nach einer manuellen Meldung kann er ihren Link in der Notiz hinterlegen.
- 02.12.2026 · Umsetzung. „Einstellungen › Hilfe“ öffnet Produktfeedback. Die lokale Notiz nach [[DV-19 - Produktfeedback v1]] nimmt weitere versionierte Beurteilungen und einen optionalen externen Meldungslink auf. Die Kopiervorschau beginnt leer und bleibt Sitzungszustand. Tests prüfen das Anhängen, die erneute Freigabe nach Textänderungen und den tatsächlich kopierten Text.

---
type: PBI
parent: "[[F-16 - Operative Handwerkersteuerung]]"
order: 60000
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
  - "[[docs/entities/ENT-18 - Angebot]]"
business-rules:
  - "[[docs/business-rules/DF-12 - Gemeinschaftstrennung]]"
  - "[[docs/business-rules/DF-13 - Historie und kontrollierte Entfernung]]"
  - "[[docs/business-rules/DF-17 - Angebotsfassungen und Vergleich]]"
decisions:
  - "[[docs/decisions/K-01 - Beirat als erster Produkteinstieg]]"
  - "[[docs/decisions/K-10 - Manuelle Quellenübernahme und Registerimport vorsehen]]"
hypotheses:
  - "[[docs/hypothesis/H-01 - Beiratsfokus deckt den ersten Pilotbedarf]]"
pages: []
user-flows: []
---

# PBI-38 · Angebote fachlich vergleichen

**Planungsstand:** Konzeptentwurf · **Umfang:** Später

## User Story

Als Beirat möchte ich Angebote zum gleichen Leistungsstand vergleichen, damit ich eine spätere Beschaffungsentscheidung nachvollziehbar vorbereite.

## Akzeptanzkriterien

1. Im Vorgang lassen sich eigenständige Angebotsfassungen zu einer vorhandenen Quelle und einem Anbieter der Gemeinschaft erfassen. Der Vergleich zeigt Anbieter, Beleg, Leistungsstand, Angebotsfassung, Ausschlüsse und Termine.
2. Der Vergleich unterstützt null, ein oder mehrere Angebote. Unterschiedliche Leistungsstände, Netto- und Bruttobeträge sowie unbekannte Angaben bleiben erkennbar. Ältere Fassungen bleiben abrufbar.
3. Eine intern bevorzugte Angebotsfassung erhält eine ausdrückliche Auswahl und Begründung. Eine spätere Fassung erhält ihre eigene Prüfung, bevor sie die Präferenz ersetzen kann.

## Herkunft und Regeln

Alt FR-06/07; US-03 Kontext. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-11 - Nachricht und Original zuordnen]]

## Refinementgrenze

Die erste Fassung unterstützt die interne Vorbereitung der Beschaffungsentscheidung. Anfrage, Auftrag, Nachträge und formelle Abnahme sind eigene Abläufe.

## Business Rules

[[DF-17 - Angebotsfassungen und Vergleich]].

## Kommentare

- 02.12.2026 · Entscheidungen des Produktverantwortlichen.
  - Der Beirat erfasst und vergleicht Angebote im jeweiligen Vorgang. Er ordnet ein Angebot manuell einer vorhandenen Quelle des Vorgangs und einem Anbieter mit der Rolle „Dritte“ in derselben Gemeinschaft zu.
  - Angebotsfassung und Leistungsstand werden getrennt erfasst. Eine Überarbeitung erhält eine neue Fassung mit Vorgängerbezug. Ältere Fassungen bleiben abrufbar und unterschiedliche Leistungsstände sind sichtbar.
  - Beträge werden wie belegt in EUR erfasst und als netto, brutto oder ungeklärt angezeigt. Fehlende Beträge, Ausführungstermine und Ausschlüsse bleiben sichtbar unbekannt.
  - Eine konkrete Angebotsfassung kann begründet als interne Präferenz markiert werden. Eine neuere Fassung wird separat geprüft, bevor sie die Präferenz ersetzen kann.
- 02.12.2026 · Umsetzung. „Vorgänge › Verlauf“ öffnet den Vergleich des Vorgangs. Er zeigt aktuelle und frühere Fassungen, Preisbasis und sichtbare Wissenslücken. Überarbeiten legt eine eigene Notiz nach [[DV-20 - Angebot v1]] an. Die begründete Präferenz bleibt bei ihrer geprüften Fassung, bis der Beirat sie ausdrücklich ändert. Unit-, DOM- und Obsidian-Tests decken Gemeinschaftsgrenzen, geänderte Belege, unbekannte Preise, erhaltene Fassungen und die erneute Auswahl ab.

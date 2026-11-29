---
type: PBI
parent: "[[F-07 - Entscheidungskarten entscheiden]]"
order: 25000
actors:
  - "[[ACT-01-Beirat]]"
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
  - "[[docs/entities/ENT-04 - Vorgang]]"
  - "[[docs/entities/ENT-05 - Termin]]"
  - "[[docs/entities/ENT-06 - Verlaufseintrag]]"
  - "[[docs/entities/ENT-09 - Entscheidungskarte]]"
business-rules:
  - "[[docs/business-rules/DF-01 - Beiratsarbeit und Befugnis]]"
  - "[[docs/business-rules/DF-07 - Wahl, Entwurf und Versand]]"
  - "[[docs/business-rules/DF-12 - Gemeinschaftstrennung]]"
  - "[[docs/business-rules/DF-15 - Entscheidungskarte und Beschluss]]"
decisions:
  - "[[docs/decisions/K-01 - Beirat als erster Produkteinstieg]]"
  - "[[docs/decisions/K-04 - Wochenpaket beim Einstieg aktualisieren]]"
hypotheses:
  - "[[docs/hypothesis/H-03 - Wochenarbeit bleibt innerhalb einer Stunde]]"
  - "[[docs/hypothesis/H-06 - Vorbereitete Wochenarbeit ist ohne verpflichtende KI nützlich]]"
  - "[[docs/hypothesis/H-08 - Der Pilot kann den Kernablauf selbstständig fortführen]]"
pages:
  - "[[docs/design/sitemap/VIEW-02 - Wochenarbeit]]"
user-flows:
  - "[[docs/design/user-flows/FLOW-01 - Gesamtfluss des Beirats-MVP]]"
  - "[[docs/design/user-flows/FLOW-02 - Wochenarbeit geführt]]"
---

# PBI-16 · Wahl mit Kontextnotiz bestätigen

**Planungsstand:** Konzeptentwurf · **Umfang:** MVP

## User Story

Als Beirat möchte ich meine Wahl mit einer ergänzenden Notiz bestätigen, damit die Folgearbeit meine Absicht berücksichtigt.

## Akzeptanzkriterien

1. Wahl, Notiz, Zeitpunkt, Gemeinschaft und betroffene Vorgänge werden gemeinsam festgehalten.
2. Mehrere Entscheidungen können intern übernommen werden; die Aktion versendet nichts.
3. Vertagen bewahrt offenen Bedarf und nächsten Prüfzeitpunkt; kein Vorgang wird dadurch erledigt.

## Herkunft und Regeln

P FR-W4; US-08; DF-01/07/15. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-15 - Eine Entscheidungsvorlage prüfen]]

## Refinementgrenze

Fachlich prüfbarer Entwurf. Aufwand, technische Lösung und Umsetzungsfreigabe sind offen. Anwendbare Qualitätsanforderungen und offene Entscheidungen im [[02-MVP-PRD]] gehören zur Abnahme.

## Business Rules

[[DF-01 - Beiratsarbeit und Befugnis]], [[DF-07 - Wahl, Entwurf und Versand]], [[DF-15 - Entscheidungskarte und Beschluss]].

## Kommentare

- 29.11.2026 · Entscheidungen des Produktverantwortlichen für den ersten Schnitt.
  - Der Beirat wählt eine ausgearbeitete Option ausdrücklich. Die Empfehlung dient als Orientierung. Die Kontextnotiz ist freiwillig.
  - Wahl und Notiz werden je Karte vorbereitet. Anschließend bestätigt der Beirat die ausgewählten Karten gemeinsam und erhält je Karte Rückmeldung. Die Aktion ist intern, die Folgearbeit wird in [[PBI-17 - Folgearbeit aus Entscheidungen vorbereiten]] umgesetzt.
  - Beim Vertagen ist ein Prüfzeitpunkt Pflicht. Der Vorschlag ist der erste Tag der nächsten Woche gemäß „Wochenbeginn“. Parken ist terminlos und folgt später.
  - Eine bestätigte Wahl wird korrigiert, indem der Beirat die Karte ausdrücklich wieder öffnet und die geänderte Wahl erneut bestätigt. Bis dahin bleiben die Angaben der letzten Bestätigung gespeichert.
- 29.11.2026 · Umsetzung des ersten Schnitts.
  - Kriterium 1: Der bestehende Kartendatensatz speichert die ausdrücklich gewählte Option, die freiwillige Kontextnotiz und den UTC-Zeitpunkt gemeinsam mit dem Status. Gemeinschaft und Vorgänge werden bei der Bestätigung geprüft.
  - Kriterium 2: Vorbereitete Wahlen bleiben bis zur Bestätigung in der Wochenansicht. Die Sammelaktion meldet Erfolg oder Fehler je Karte. Fehlgeschlagene Karten bleiben zur Überarbeitung vorgemerkt. Die Folgeverarbeitung gehört zu PBI-17.
  - Kriterium 3: Vertagen setzt einen künftigen Prüfzeitpunkt voraus. Die Karte kommt am Prüfdatum wieder für die Auswahl infrage. Die zugehörigen Vorgänge werden durch die Aktion nicht verändert.
  - Korrekturen erfolgen über „Wieder öffnen“ und eine neue ausdrückliche Wahl. Der bisher bestätigte Optionswortlaut bleibt geschützt, solange diese Wahl gespeichert ist. Parken folgt später.
  - Tests: `tests/unit/domain/week/decision-card.test.ts`, `tests/unit/domain/week/selection.test.ts`, `tests/unit/application/week/decision-actions.test.ts`, `tests/dom/presentation/week/decision-confirmation.test.ts` und `tests/e2e/specs/week.e2e.ts`.

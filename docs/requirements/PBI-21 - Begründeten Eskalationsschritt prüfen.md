---
type: PBI
parent: "[[F-09 - Verwaltungszusagen nachfassen]]"
order: 33000
actors:
  - "[[ACT-01-Beirat]]"
  - "[[ACT-02-Verwaltung]]"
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
  - "[[docs/entities/ENT-04 - Vorgang]]"
  - "[[docs/entities/ENT-05 - Termin]]"
  - "[[docs/entities/ENT-06 - Verlaufseintrag]]"
  - "[[docs/entities/ENT-07 - Quelle]]"
  - "[[docs/entities/ENT-11 - Versanddokumentation]]"
  - "[[docs/entities/ENT-13 - Eskalation]]"
business-rules:
  - "[[docs/business-rules/DF-03 - Terminbedeutung]]"
  - "[[docs/business-rules/DF-04 - Fehlender Termin]]"
  - "[[docs/business-rules/DF-05 - Eskalationsleiter und Fristen]]"
  - "[[docs/business-rules/DF-06 - Reaktion und Pause]]"
  - "[[docs/business-rules/DF-08 - Quellenabdeckung]]"
  - "[[docs/business-rules/DF-12 - Gemeinschaftstrennung]]"
decisions:
  - "[[docs/decisions/K-06 - Eskalation an Versand und Fristen ausrichten]]"
hypotheses:
  - "[[docs/hypothesis/H-01 - Beiratsfokus deckt den ersten Pilotbedarf]]"
  - "[[docs/hypothesis/H-03 - Wochenarbeit bleibt innerhalb einer Stunde]]"
  - "[[docs/hypothesis/H-08 - Der Pilot kann den Kernablauf selbstständig fortführen]]"
pages:
  - "[[docs/design/sitemap/VIEW-02 - Wochenarbeit]]"
  - "[[docs/design/sitemap/VIEW-04 - Postausgang]]"
user-flows:
  - "[[docs/design/user-flows/FLOW-01 - Gesamtfluss des Beirats-MVP]]"
  - "[[docs/design/user-flows/FLOW-02 - Wochenarbeit geführt]]"
  - "[[docs/design/user-flows/FLOW-05 - Senden, dokumentieren und nachhalten]]"
---

# PBI-21 · Begründeten Eskalationsschritt prüfen

**Planungsstand:** Konzeptentwurf · **Umfang:** MVP

## User Story

Als Beirat möchte ich für offene Verwaltungszusagen einen begründeten Eskalationsvorschlag sehen, damit ausbleibende Reaktionen nicht unsichtbar werden.

## Akzeptanzkriterien

1. Vorschlag benennt auslösende Zusage, bekannten Versand, geltenden Termin, Quellenstand und Stufe.
2. Am 16.11. dokumentierter Versand mit Antworttermin 30.11. führt am 23.11. nicht wegen Wochenwechsel zur nächsten Stufe.
3. Entwurf ohne Versand startet keine Reaktionsfrist; wiederholtes Prüfen vollzieht keinen Schritt.
4. Termin erfragen, Antworttermin vorschlagen, förmlich nachfassen und Bericht/ETV vormerken bleiben Arbeitsvorschläge mit menschlicher Prüfung.

## Herkunft und Regeln

P FR-L1/L2/L3; US-10; DF-03/04/05/08. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-09 - Termin und Wiedervorlage trennen]], [[PBI-12 - Verlauf nachvollziehen]], [[PBI-20 - Tatsächlichen Versand dokumentieren]]

## Refinementgrenze

Fachlich prüfbarer Entwurf. Aufwand, technische Lösung und Umsetzungsfreigabe sind offen. Anwendbare Qualitätsanforderungen und offene Entscheidungen im [[02-MVP-PRD]] gehören zur Abnahme.

## Business Rules

[[DF-03 - Terminbedeutung]], [[DF-04 - Fehlender Termin]], [[DF-05 - Eskalationsleiter und Fristen]], [[DF-08 - Quellenabdeckung]].

## Kommentare

- 29.11.2026 · Entscheidungen des Produktverantwortlichen für den ersten Schnitt.
  - „Woche“ erhält den Abschnitt „Nachhalten“. Der Beirat prüft dort Vorschläge für offene Verwaltungszusagen und kann Vorgang, Versandbeleg und Quellen öffnen.
  - Der Beirat ordnet einen tatsächlichen Versandbeleg für jeden betroffenen Vorgang ausdrücklich einer Eskalationsstufe zu. Das geht auch nachträglich für bestehende Belege.
  - Eine versandte Terminanfrage ohne Antworttermin wird frühestens nach sieben Kalendertagen erneut geprüft. Für höhere Stufen wird der tatsächlich kommunizierte Antworttermin geklärt. 14 und zehn Tage dienen als Arbeitsvorschläge für neu zu kommunizierende Antworttermine.
  - Der Abschnitt zeigt den Quellenstand und bekannte Lücken. Erst wenn der Beirat nach der Quellenprüfung bestätigt, dass ihm keine relevante Antwort bekannt ist, erscheint ein begründeter nächster Schritt.
- 29.11.2026 · Umsetzung des ersten Schnitts.
  - Kriterien 1 und 4: „Nachhalten“ zeigt die Verwaltungszusage, geltende Termine, bekannte Versandbelege mit ihrer Einordnung und die verknüpften Quellen. Der Beirat speichert die Stufe je Beleg und Vorgang nach [[DV-13 - Eskalationszuordnung v1]]. Gewöhnliche Mitteilungen können als „Kein Eskalationsschritt“ eingeordnet werden. Die sichtbaren Schritte bleiben Vorschläge für den Beirat.
  - Kriterien 2 und 3: Kommunizierte Antworttermine gelten bis Tagesende. Terminanfragen ohne Antworttermin sind frühestens am siebten Kalendertag wieder prüfbar. Der Vorschlag erscheint erst nach Quellenprüfung. Ein neuer Quellenstand erfordert eine neue Bestätigung. Prüfung und Vorschlag sind rein lesend.
  - Freigaben und Pausen folgen in [[PBI-22 - Eskalationen begrenzen oder aussetzen]]. Das Einordnen tatsächlicher Antworten folgt in [[PBI-23 - Reaktion richtig einordnen]].
  - Tests: `tests/unit/domain/outbox/escalation.test.ts`, `tests/unit/application/outbox/escalation.test.ts`, `tests/dom/presentation/week/escalation.test.ts` und `tests/e2e/specs/escalation.e2e.ts`. Geprüft werden unter anderem der Wochenwechsel bei laufender Frist, die Zuordnung eines vorhandenen Belegs und die erneute Quellenprüfung nach Änderung einer Quellennotiz.

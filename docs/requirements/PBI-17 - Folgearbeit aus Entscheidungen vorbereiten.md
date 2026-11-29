---
type: PBI
parent: "[[F-07 - Entscheidungskarten entscheiden]]"
order: 26000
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
  - "[[docs/entities/ENT-09 - Entscheidungskarte]]"
  - "[[docs/entities/ENT-10 - Nachrichtenentwurf]]"
  - "[[docs/entities/ENT-11 - Versanddokumentation]]"
  - "[[docs/entities/ENT-12 - To-do]]"
business-rules:
  - "[[docs/business-rules/DF-07 - Wahl, Entwurf und Versand]]"
  - "[[docs/business-rules/DF-12 - Gemeinschaftstrennung]]"
decisions:
  - "[[docs/decisions/K-04 - Wochenpaket beim Einstieg aktualisieren]]"
  - "[[docs/decisions/K-11 - Lokalen Obsidian-Kern ohne Konto und KI-Pflicht anbieten]]"
hypotheses:
  - "[[docs/hypothesis/H-03 - Wochenarbeit bleibt innerhalb einer Stunde]]"
  - "[[docs/hypothesis/H-06 - Vorbereitete Wochenarbeit ist ohne verpflichtende KI nützlich]]"
pages:
  - "[[docs/design/sitemap/VIEW-02 - Wochenarbeit]]"
  - "[[docs/design/sitemap/VIEW-03 - Vorgänge und Vorgangsakte]]"
user-flows:
  - "[[docs/design/user-flows/FLOW-01 - Gesamtfluss des Beirats-MVP]]"
  - "[[docs/design/user-flows/FLOW-02 - Wochenarbeit geführt]]"
---

# PBI-17 · Folgearbeit aus Entscheidungen vorbereiten

**Planungsstand:** Konzeptentwurf · **Umfang:** MVP

## User Story

Als Beirat möchte ich passende Texte und To-dos aus bestätigten Entscheidungen erhalten, damit ich nicht dieselbe Entscheidung mehrfach übertragen muss.

## Akzeptanzkriterien

1. Texte und konkrete To-dos berücksichtigen tatsächliche Wahl und Notiz; ihr Entscheidungsbezug ist sichtbar.
2. Wiederholung erzeugt keine doppelten To-dos oder Entwürfe.
3. Geänderte oder zurückgenommene Entscheidungen markieren frühere Folgefassungen als überholt und erneut prüfbedürftig.
4. Bereits dokumentierter tatsächlicher Versand wird durch eine neue Entscheidung nicht rückwirkend geändert.

## Herkunft und Regeln

P FR-W5; US-08; DF-07. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-16 - Wahl mit Kontextnotiz bestätigen]], [[PBI-10 - Eigenes To-do nachhalten]]

## Refinementgrenze

Fachlich prüfbarer Entwurf. Aufwand, technische Lösung und Umsetzungsfreigabe sind offen. Anwendbare Qualitätsanforderungen und offene Entscheidungen im [[02-MVP-PRD]] gehören zur Abnahme.

## Business Rules

[[DF-07 - Wahl, Entwurf und Versand]].

## Kommentare

- 29.11.2026 · Entscheidungen des Produktverantwortlichen für den ersten Schnitt.
  - In „Woche“ bereitet der Beirat die Folgearbeit für ausgewählte bestätigte Karten ausdrücklich vor. Vor dem Schreiben sieht er, was je Karte angelegt wird.
  - Die tatsächlich gewählte Option liefert einen konkreten To-do-Vorschlag. Der Beirat wählt einen Nachrichtenentwurf ausdrücklich aus. Die Kontextnotiz bleibt intern und steht für die Prüfung zur Verfügung.
  - Ein Nachrichtenentwurf ist eine verknüpfte Markdown-Notiz je Entscheidung und ausdrücklich gewähltem Empfänger derselben Gemeinschaft. Bündelung und Sprachfassungen sind spätere Schritte.
  - Beim Wiederöffnen wird frühere Folgearbeit prüfbedürftig. Bei erneuter Bestätigung oder Rücknahme wird sie als überholt kenntlich gemacht und bleibt in der Historie. Bereits dokumentierter Versand bleibt unverändert.
- 29.11.2026 · Umsetzung des ersten Schnitts.
  - Kriterium 1: Der Beirat prüft die vorgeschlagene Handlung je Karte und kann die Vorschauen gemeinsam übernehmen. Bei ausdrücklicher Auswahl entsteht zusätzlich eine Entwurfsnotiz mit einem Empfänger derselben Gemeinschaft. Die gewählte Option bestimmt die Vorschläge. Die interne Kontextnotiz bleibt an Karte und To-do.
  - Kriterium 2: Entscheidung und Bestätigungsstand identifizieren das To-do. Beim Entwurf gehört der Empfänger zum Schlüssel. Wiederholung und Fortsetzen nach einem Teilfehler verwenden vorhandene Notizen.
  - Kriterien 3 und 4: Die Ansichten kennzeichnen prüfbedürftige und überholte Folgearbeit. Frühere Notizen bleiben auffindbar. Der Versand wird später separat dokumentiert und durch diese Aktion nicht geschrieben. Bündelung und Sprachfassungen folgen mit PBI-18 und PBI-19.
  - Tests: `tests/unit/application/week/decision-follow-up.test.ts`, `tests/dom/presentation/week/decision-follow-up.test.ts` und `tests/e2e/specs/week.e2e.ts`.

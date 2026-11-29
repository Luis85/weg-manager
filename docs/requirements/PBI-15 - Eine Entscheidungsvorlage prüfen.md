---
type: PBI
parent: "[[F-07 - Entscheidungskarten entscheiden]]"
order: 24000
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
  - "[[docs/entities/ENT-04 - Vorgang]]"
  - "[[docs/entities/ENT-07 - Quelle]]"
  - "[[docs/entities/ENT-08 - Dokument]]"
  - "[[docs/entities/ENT-09 - Entscheidungskarte]]"
  - "[[docs/entities/ENT-10 - Nachrichtenentwurf]]"
business-rules:
  - "[[docs/business-rules/DF-01 - Beiratsarbeit und Befugnis]]"
  - "[[docs/business-rules/DF-08 - Quellenabdeckung]]"
  - "[[docs/business-rules/DF-10 - Vertraulichkeitsprüfung]]"
  - "[[docs/business-rules/DF-15 - Entscheidungskarte und Beschluss]]"
decisions:
  - "[[docs/decisions/K-01 - Beirat als erster Produkteinstieg]]"
  - "[[docs/decisions/K-04 - Wochenpaket beim Einstieg aktualisieren]]"
  - "[[docs/decisions/K-11 - Lokalen Obsidian-Kern ohne Konto und KI-Pflicht anbieten]]"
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

# PBI-15 · Eine Entscheidungsvorlage prüfen

**Planungsstand:** Konzeptentwurf · **Umfang:** MVP

## User Story

Als Beirat möchte ich Kontext, echte Optionen, Folgen und einen Empfehlungsentwurf prüfen, damit ich informiert über mein Vorgehen entscheide.

## Akzeptanzkriterien

1. Kontext und Empfehlung verweisen auf Quellen; Unsicherheit und fehlende Nachweise sind sichtbar.
2. Sinnvolle Optionen enthalten Folgen; keine künstlichen Alternativen zum Erreichen einer festen Anzahl.
3. Vor der Wahl liegt ein bearbeitbarer Entwurf zur Empfehlung vor; ohne KI bleibt die Vorlage nutzbar.
4. Persönliche Vorgehensentscheidung, Beschlussentwurf und vorhandener Beschlussnachweis sind unterschiedlich bezeichnet.

## Herkunft und Regeln

P FR-W3; US-07; DF-01/08/15. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-12 - Verlauf nachvollziehen]], [[PBI-14 - Entscheidungsauswahl und Überlauf prüfen]]

## Refinementgrenze

Fachlich prüfbarer Entwurf. Aufwand, technische Lösung und Umsetzungsfreigabe sind offen. Anwendbare Qualitätsanforderungen und offene Entscheidungen im [[02-MVP-PRD]] gehören zur Abnahme.

## Business Rules

[[DF-01 - Beiratsarbeit und Befugnis]], [[DF-08 - Quellenabdeckung]], [[DF-15 - Entscheidungskarte und Beschluss]].

## Kommentare

- 29.11.2026 · Entscheidungen des Produktverantwortlichen für den ersten Schnitt.
  - Die Vorlage wird aus „Woche“ für einen regulären oder dringenden Vorgang geöffnet. Der erste Speichervorgang legt die Karte an. Weitere Aufrufe öffnen dieselbe Karte.
  - Bis zu vier Optionen stehen in flachen Obsidian-Properties. Jede eingegebene Option hat eine Bezeichnung und Folgen. Eine echte Option reicht. Eine noch leere Optionsliste bleibt als unvollständige Vorlage erkennbar.
  - Der Kontext startet mit Thema und Ergebnis des Vorgangs. Ein vorhandener nächster Schritt wird als bearbeitbarer Empfehlungsentwurf übernommen. Die Empfehlung kann einer Option zugeordnet werden.
  - Kontext und Empfehlung haben jeweils Quellenbezüge. Fehlende Quellen und Unsicherheit werden sichtbar. Beschlussentwurf und Quelle eines vorhandenen Beschlussnachweises sind eigene Felder. Die persönliche Vorgehensentscheidung wird erst in [[PBI-16 - Wahl mit Kontextnotiz bestätigen]] erfasst.
- 29.11.2026 · Umsetzung des ersten Schnitts.
  - Kriterien 1 und 3: Die Karte zeigt getrennte Quellenfelder für Kontext und Empfehlung, fehlende Quellen und ungeprüfte Eingänge. Die Unsicherheit und der vorbefüllte Empfehlungsentwurf lassen sich bearbeiten.
  - Kriterium 2: Bis zu vier flache Optionsslots speichern Bezeichnung, optionales Detail und Folgen. Bereits eine ausgearbeitete Option reicht. Eine leere Vorlage zeigt ihren Bearbeitungsstand.
  - Kriterium 4: Persönliche Vorgehensentscheidung, Beschlussentwurf und Beschlussnachweis sind separat bezeichnet. Wahl und Folgearbeit gehören zu PBI-16 und PBI-17. Die Karte speichert einen Quellenverweis als Nachweis.
  - Tests: `tests/unit/domain/week/decision-card.test.ts`, `tests/unit/application/week/decision-cards.test.ts`, `tests/dom/presentation/week/decision-card.test.ts` und `tests/e2e/specs/week.e2e.ts`.

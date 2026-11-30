---
type: PBI
parent: "[[F-10 - Lagecheck und Wiedereinstieg]]"
order: 37000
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
  - "[[docs/entities/ENT-05 - Termin]]"
  - "[[docs/entities/ENT-06 - Verlaufseintrag]]"
  - "[[docs/entities/ENT-07 - Quelle]]"
  - "[[docs/entities/ENT-14 - Übergabe]]"
business-rules:
  - "[[docs/business-rules/DF-03 - Terminbedeutung]]"
  - "[[docs/business-rules/DF-08 - Quellenabdeckung]]"
  - "[[docs/business-rules/DF-09 - Begrenzte Auswahl und Dringlichkeit]]"
  - "[[docs/business-rules/DF-12 - Gemeinschaftstrennung]]"
decisions:
  - "[[docs/decisions/K-04 - Wochenpaket beim Einstieg aktualisieren]]"
  - "[[docs/decisions/K-05 - Sieben reguläre Entscheidungen mit sichtbarem Überlauf]]"
  - "[[docs/decisions/K-06 - Eskalation an Versand und Fristen ausrichten]]"
  - "[[docs/decisions/K-09 - Vollständige mobile Wochenarbeit unterstützen]]"
  - "[[docs/decisions/K-10 - Manuelle Quellenübernahme und Registerimport vorsehen]]"
hypotheses:
  - "[[docs/hypothesis/H-03 - Wochenarbeit bleibt innerhalb einer Stunde]]"
  - "[[docs/hypothesis/H-04 - Sieben Entscheidungen sind ein brauchbares Arbeitsbudget]]"
  - "[[docs/hypothesis/H-07 - Obsidian trägt die tatsächliche mobile Arbeit]]"
  - "[[docs/hypothesis/H-08 - Der Pilot kann den Kernablauf selbstständig fortführen]]"
pages:
  - "[[docs/design/sitemap/VIEW-01 - Lage]]"
user-flows:
  - "[[docs/design/user-flows/FLOW-01 - Gesamtfluss des Beirats-MVP]]"
  - "[[docs/design/user-flows/FLOW-03 - Lagecheck unterwegs]]"
---

# PBI-24 · Zwischendurch Dringlichkeit prüfen

**Planungsstand:** Konzeptentwurf · **Umfang:** MVP

## User Story

Als Beirat möchte ich seit der letzten Übergabe neue Verlaufseinträge und zeitkritische Vorgänge sehen, damit ich gezielt vor der nächsten Wochenarbeit eingreife.

## Akzeptanzkriterien

1. Letzte Übergabe, neue Verlaufseinträge und nächster geplanter Wochenzeitpunkt sind erkennbar.
2. Fristen vor diesem Zeitpunkt, nötige Unterschriften, akute Gebäudeprobleme und drohende Kosten können hervorgehoben und menschlich korrigiert werden.
3. Ungeprüfte Portalnachricht erscheint als Lücke; daraus folgt weder keine Antwort noch alles kann warten.
4. Nicht dringliche Vorgänge bleiben in der Wochenarbeit erhalten.

## Herkunft und Regeln

P FR-A1/A2/E5; US-11; DF-08/09. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-12 - Verlauf nachvollziehen]], [[PBI-09 - Termin und Wiedervorlage trennen]]

## Refinementgrenze

Fachlich prüfbarer Entwurf. Aufwand, technische Lösung und Umsetzungsfreigabe sind offen. Anwendbare Qualitätsanforderungen und offene Entscheidungen im [[02-MVP-PRD]] gehören zur Abnahme.

## Business Rules

[[DF-08 - Quellenabdeckung]], [[DF-09 - Begrenzte Auswahl und Dringlichkeit]].

## Kommentare

- 30.11.2026 · Entscheidungen des Produktverantwortlichen für den ersten Schnitt.
  - „Lage“ zeigt neue Verlaufseinträge seit der letzten bestätigten Übergabe. Solange es keine bestätigte Übergabe gibt, zeigt die Ansicht die letzten sieben Kalendertage und den Hinweis „Keine bestätigte Übergabe“.
  - Der eingestellte Wochentag bestimmt den nächsten Wochenzeitpunkt. Die Ansicht zeigt überfällige Fristen und Fristen bis einschließlich dieses Tages.
  - Der Beirat ergänzt Dringlichkeit am Vorgang mit einem Grund wie nötiger Unterschrift, akutem Gebäudeproblem, drohenden Kosten oder einem sonstigen Grund. Eine begründete Zurückstufung ändert die Hervorhebung. Die erfasste Frist bleibt in der Ansicht sichtbar.
  - Der Beirat markiert erfasste Portalquellen ausdrücklich als geprüft. Bis dahin zeigt „Lage“ die offene Quellenprüfung auch bei Quellen, die bereits einem Vorgang zugeordnet sind.
- 30.11.2026 · Umsetzung des ersten Schnitts.
  - Kriterium 1: „Lage“ zeigt den nächsten eingestellten Wochenarbeitstag und die Verlaufseinträge der letzten sieben Kalendertage nach Erfassungsdatum. Ein bekannter Ereignistag wird separat gezeigt. Der Hinweis „Keine bestätigte Übergabe“ kennzeichnet den Zeitraum, bis PBI-25 bestätigte Übergaben erfasst.
  - Kriterien 2 und 4: „Lage“ zeigt die Termine bis einschließlich des Wochenarbeitstags. Der Beirat kann einen Vorgang hervorheben, mit Begründung zurückstufen oder die manuelle Einstufung zurücksetzen. Fristen und Wiedervorlagen sind unterscheidbar. Die erfasste Frist bleibt bei der Zurückstufung sichtbar. Die Wochenarbeit richtet sich weiter nach ihren eigenen Auswahlregeln.
  - Kriterium 3: Eine erfasste Portalnachricht bleibt auch nach Zuordnung offen, bis der Beirat den angezeigten Text geprüft und dies bestätigt hat. Das Plugin prüft den gespeicherten Text bei der Bestätigung erneut. Fehlende und unlesbare Datengrundlagen erscheinen als Prüfbedarf.
  - Tests: `tests/unit/domain/overview/overview.test.ts`, `tests/unit/application/overview/overview.test.ts`, `tests/dom/presentation/overview/overview.test.ts` und `tests/e2e/specs/overview.e2e.ts`. Geprüft werden unter anderem der Wochenstichtag, das Sieben-Tage-Fenster, die Gemeinschaftstrennung, die Zurückstufung mit sichtbarer Frist und die Portalprüfung.

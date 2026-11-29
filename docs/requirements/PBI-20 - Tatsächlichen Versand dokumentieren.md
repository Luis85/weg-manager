---
type: PBI
parent: "[[F-08 - Kommunikation vorbereiten und Versand erfassen]]"
order: 30000
actors:
  - "[[ACT-01-Beirat]]"
  - "[[ACT-02-Verwaltung]]"
  - "[[ACT-03-Eigentuemer]]"
  - "[[ACT-06-Kommunikationswerkzeug]]"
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
  - "[[docs/entities/ENT-02 - Person und Rolle]]"
  - "[[docs/entities/ENT-04 - Vorgang]]"
  - "[[docs/entities/ENT-06 - Verlaufseintrag]]"
  - "[[docs/entities/ENT-10 - Nachrichtenentwurf]]"
  - "[[docs/entities/ENT-11 - Versanddokumentation]]"
business-rules:
  - "[[docs/business-rules/DF-05 - Eskalationsleiter und Fristen]]"
  - "[[docs/business-rules/DF-07 - Wahl, Entwurf und Versand]]"
  - "[[docs/business-rules/DF-12 - Gemeinschaftstrennung]]"
decisions:
  - "[[docs/decisions/K-06 - Eskalation an Versand und Fristen ausrichten]]"
  - "[[docs/decisions/K-10 - Manuelle Quellenübernahme und Registerimport vorsehen]]"
hypotheses:
  - "[[docs/hypothesis/H-03 - Wochenarbeit bleibt innerhalb einer Stunde]]"
  - "[[docs/hypothesis/H-05 - Manuelle Eingangsübernahme bleibt alltagstauglich]]"
  - "[[docs/hypothesis/H-08 - Der Pilot kann den Kernablauf selbstständig fortführen]]"
pages:
  - "[[docs/design/sitemap/VIEW-04 - Postausgang]]"
user-flows:
  - "[[docs/design/user-flows/FLOW-01 - Gesamtfluss des Beirats-MVP]]"
  - "[[docs/design/user-flows/FLOW-05 - Senden, dokumentieren und nachhalten]]"
---

# PBI-20 · Tatsächlichen Versand dokumentieren

**Planungsstand:** Konzeptentwurf · **Umfang:** MVP

## User Story

Als Beirat möchte ich nur wirklich versandte Nachrichten mit ihrer Fassung erfassen, damit Entwürfe nicht als gestellte Anfragen zählen.

## Akzeptanzkriterien

1. Eine ausdrückliche Nutzeraktion dokumentiert tatsächlichen Versand mit Datum, Empfänger, Fassung und Bezug.
2. Bei drei Entwürfen und einem Versand bleibt genau eine Nachricht als versandt erfasst.
3. Aus Versand folgt weder Zustellung noch Antwort oder Erfüllung; ein lokaler Korrekturvermerk behauptet keinen Rückruf der Nachricht.
4. Das Plugin versendet keine Nachricht automatisch.

## Herkunft und Regeln

P G4; P NFR-1; US-09; DF-07. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-18 - Nachrichten je Gemeinschaft bündeln]]

## Refinementgrenze

Fachlich prüfbarer Entwurf. Aufwand, technische Lösung und Umsetzungsfreigabe sind offen. Anwendbare Qualitätsanforderungen und offene Entscheidungen im [[02-MVP-PRD]] gehören zur Abnahme.

## Business Rules

[[DF-05 - Eskalationsleiter und Fristen]], [[DF-07 - Wahl, Entwurf und Versand]].

## Kommentare

- 29.11.2026 · Entscheidungen des Produktverantwortlichen für den ersten Schnitt.
  - Ein eigener Datensatz dokumentiert genau einen tatsächlichen Versand. Der „Postausgang“ und die Verläufe der verknüpften Vorgänge zeigen denselben Beleg.
  - Im Beleg steht der tatsächlich versandte Text als Momentaufnahme. Bei Eigentümerinformationen wählt der Beirat ausdrücklich Deutsch, Englisch oder beide tatsächlich versandten Fassungen.
  - Der Beirat bestätigt das Versanddatum, den Kanal und die tatsächlichen Empfänger. Das Datum schlägt den heutigen Tag vor. Bei einer Eigentümerinformation nennt der Beirat den Verteiler. Nachrichtenreferenz und Bemerkung sind freiwillig.
  - Berichtigungen werden als verknüpfte Korrekturvermerke ergänzt. Einen erneuten tatsächlichen Versand dokumentiert der Beirat ausdrücklich als neuen Eintrag. Ein Korrekturvermerk ist eine lokale Berichtigung des Belegs.
- 29.11.2026 · Umsetzung des ersten Schnitts.
  - Kriterien 1 und 2: Der Beirat bestätigt Datum, Kanal, Empfänger und Vorschautext. Bei Eigentümerinformationen wählt er ausdrücklich die versandten Sprachfassungen. Nur die Bestätigung erzeugt einen [[DV-11 - Versandbeleg v1|Versandbeleg]]. Der Postausgang und die verknüpften Vorgangsverläufe zeigen denselben Beleg. Ein Wiederholungsversand wird vom früheren Beleg aus eigens erfasst.
  - Kriterien 3 und 4: Ein [[DV-12 - Versandkorrektur v1|Korrekturvermerk]] ergänzt den ursprünglichen Beleg. Zustellung, Antwort, Erfüllung und Rückruf bleiben außerhalb der Versanddokumentation. Die Übergabe an den Versandkanal erfolgt weiterhin von Hand. Begründete Eskalationsvorschläge folgen in [[PBI-21 - Begründeten Eskalationsschritt prüfen]].
  - Tests: `tests/unit/domain/outbox/dispatch.test.ts`, `tests/unit/application/outbox/dispatch.test.ts`, `tests/dom/presentation/outbox/` und `tests/e2e/specs/outbox.e2e.ts`. Geprüft werden unter anderem ein bestätigter Versand bei drei Entwürfen, der unveränderte Originalbeleg nach einer Korrektur und die englische Fassung in Obsidian.

---
type: PBI
parent: "[[F-11 - Vertraulichkeit und gezielte Übergabe]]"
order: 42000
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
  - "[[docs/entities/ENT-06 - Verlaufseintrag]]"
  - "[[docs/entities/ENT-07 - Quelle]]"
  - "[[docs/entities/ENT-08 - Dokument]]"
  - "[[docs/entities/ENT-15 - Ausgabestand]]"
business-rules:
  - "[[docs/business-rules/DF-10 - Vertraulichkeitsprüfung]]"
  - "[[docs/business-rules/DF-13 - Historie und kontrollierte Entfernung]]"
decisions:
  - "[[docs/decisions/K-07 - Sachstand gezielt teilen und Bewertungen intern halten]]"
  - "[[docs/decisions/K-11 - Lokalen Obsidian-Kern ohne Konto und KI-Pflicht anbieten]]"
hypotheses:
  - "[[docs/hypothesis/H-05 - Manuelle Eingangsübernahme bleibt alltagstauglich]]"
pages:
  - "[[docs/design/sitemap/VIEW-02 - Wochenarbeit]]"
  - "[[docs/design/sitemap/VIEW-03 - Vorgänge und Vorgangsakte]]"
user-flows:
  - "[[docs/design/user-flows/FLOW-01 - Gesamtfluss des Beirats-MVP]]"
  - "[[docs/design/user-flows/FLOW-07 - Sachstand gezielt ausgeben]]"
---

# PBI-27 · Unnötige private Inhalte entfernen

**Planungsstand:** Konzeptentwurf · **Umfang:** MVP

## User Story

Als Beirat möchte ich fehlerhafte oder unnötige private Inhalte kontrolliert berichtigen oder entfernen, damit ich sie nicht dauerhaft weitertragen muss.

## Akzeptanzkriterien

1. Entfernung zeigt betroffene Referenzen und benötigt bewusste Auswahl; gewöhnliches Zusammenführen löscht keine Herkunft.
2. Verweise auf entfernte Anlagen bleiben verständlich; der Löschvermerk wiederholt den entfernten privaten Inhalt nicht.
3. Vorhandene Exporte und Sicherungen werden als gesondert zu prüfende Kopien benannt; keine weltweite Löschgarantie.
4. Aufbewahrungsentscheidung wird dokumentiert; es gibt kein pauschales Nie-löschen-Versprechen.

## Herkunft und Regeln

P FR-V3; P NFR-2/6; US-12; DF-13. Quellkürzel: 01-Quellabdeckung (historische Quelle: Git-Commit `b3a1cc2`, `docs/requirements/01-Quellabdeckung.md`). Regeln: [[Product Backlog.base#Business Rules]].

## Fachliche Abhängigkeiten

[[PBI-26 - Unterlagen einstufen und korrigieren]], [[PBI-12 - Verlauf nachvollziehen]]

## Refinementgrenze

Fachlich prüfbarer Entwurf. Aufwand, technische Lösung und Umsetzungsfreigabe sind offen. Anwendbare Qualitätsanforderungen und offene Entscheidungen im [[02-MVP-PRD]] gehören zur Abnahme.

## Business Rules

[[DF-13 - Historie und kontrollierte Entfernung]].

## Kommentare

- 30.11.2026 · Für die Fortsetzung zugrunde gelegte Interviewempfehlungen („fahre fort“).
  - Der erste Schnitt umfasst ausgewählte Stellen im Quelltext und in manuellen Verlaufseinträgen sowie einzeln ausgewählte Originale. Die Identitäten der Quellennotiz und des Verlaufseintrags bleiben erhalten.
  - Die Vorschau zeigt betroffene Verweise. Bestätigte Plugin-Verweise werden durch einen neutralen Hinweis ersetzt. Ein erkannter Verweis, den das Plugin nicht sicher bereinigen kann, sperrt die Dateientfernung.
  - Ein gewähltes Original wird in den Papierkorb verschoben. Der Dialog weist darauf hin, dass dort eine wiederherstellbare Kopie verbleibt.
  - Die Aufbewahrungsentscheidung hält Datum, Art des Eingriffs und eine Grundkategorie für Behalten oder Entfernen fest. Bekannte lokale Ausgaben werden angezeigt. Papierkorb, Exporte und Sicherungen sind gesondert zu prüfende Kopien.
- 30.11.2026 · Umsetzung zu Kriterien 1–4.
  - Der Vorgangsverlauf bietet eine bestätigte Auswahl im Quelltext und im Freitext manueller Anfragen oder Notizen. Der Dialog ermöglicht auch eine dokumentierte Entscheidung zum Behalten. Die Kennungen und der übrige Text bleiben erhalten.
  - Für ein ausgewähltes Original zeigt die Vorschau erkennbare Markdown-Verweise und zugehörige Plugin-Notizen. Unterstützte Anlagenverweise werden neutral gekennzeichnet. Ein erkannter unsicherer Verweis sperrt die Entfernung. Das Original wechselt in den lokalen Papierkorb.
  - Die Vorschau benennt bekannte lokale Ausgaben und weist auf weitere Kopien wie Papierkorb, Exporte und Sicherungen hin. Eine automatische Prüfung oder Bereinigung externer Kopien und anderer Dateiformate liegt außerhalb des Schnitts.
  - Unit-Tests zu Textauswahl, Aufbewahrungsvermerk, Originalen, Vault-Adapter und parallelem Sammelentwurf prüfen die Grenzen. DOM-Tests prüfen Dialoge und den neutralen Hinweis im Postausgang. `sources.e2e.ts` prüft den Vorgang im echten Obsidian bis zum Papierkorb.

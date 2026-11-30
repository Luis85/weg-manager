---
type: Entity
id: ENT-14
status: entwurf
scope: mvp
category: bewegungsdaten
wcs: v1
date: 2026-11-22
---

# ENT-14 · Übergabe

## Zweck

Der gespeicherte Anknüpfungspunkt für den nächsten Lauf mit bis zu drei Schwerpunkten und einer Kontextnotiz. In PBI-25 bestätigt der Beirat die Übergabe in „Woche“. Die Notiz folgt [[DV-15 - Übergabe v1]].

## Felder

| Feld | Schlüssel | Typ | Pflicht | Bedeutung und Regel |
| --- | --- | --- | --- | --- |
| Technische Identität | `id` | Text | P | `handover-<uuid>` nach [[docs/adr/0007-vault-data-access.md\|ADR 0007]]. |
| Schema | `schema` | Text | P | `weg-manager.handover/v1`. |
| Am | `ended_on` | Datum | P | Bestätigungstag in Europe/Berlin. |
| Bestätigt um | `confirmed_at` | Text | P | Bestätigungszeitpunkt in UTC. |
| Ablauf | `flow` | Text | P | PBI-25 erfasst `week`. |
| Schwerpunkte | `focus_1` bis `focus_3` | Text | O | Höchstens drei Einträge für den nächsten Lauf. |
| Bezüge der Schwerpunkte | `focus_1_community_id` bis `focus_3_community_id`, `focus_1_matter_id` bis `focus_3_matter_id` | Text | O | Gemeinschaft je belegtem Slot. Ein verknüpfter Vorgang bestimmt die Gemeinschaft. |
| Betroffene Gemeinschaften | `community_ids` | Liste | P | Geltungsbereich für die Anzeige der Übergabe. |
| Notiz | Body | Text | O | Freitext für den Wiedereinstieg. |
| Bestätigter Stand | `confirmed` | Checkbox | P | Der Beirat hat die Übergabe ausdrücklich bestätigt. |

## Wertelisten

**Ablauf (geschlossen, WCS):** Woche (`week`), Lagecheck (`situation_check`).

## Beziehungen

Kann Schwerpunkte mehrerer Gemeinschaften enthalten, wenn ihre Zugehörigkeit erkennbar bleibt. Wird in Wochenarbeit und Lagecheck als letzte bestätigte Übergabe angezeigt. Feedback in der Notiz kann zu einem Produktfeedback werden.

[[ENT-01 - Gemeinschaft]], [[ENT-04 - Vorgang]], [[ENT-09 - Entscheidungskarte]], [[ENT-12 - To-do]], [[ENT-15 - Ausgabestand]], [[ENT-17 - Produktfeedback]].

## Regeln und Lebenszyklus

- Höchstens drei Schwerpunkte (WCS FR-W8, B-FR-10).
- Die Übergabe ändert weder fachliche Fristen noch Bearbeitungsstände unbemerkt.
- Neue dringende Verlaufseinträge werden durch alte Schwerpunkte nicht verdrängt ([[DF-09 - Begrenzte Auswahl und Dringlichkeit]]).
- Die jüngste bestätigte Übergabe ist der Start des nächsten Laufs. Ältere Übergaben bleiben erhalten.
- Bei ausgewählter Gemeinschaft erscheinen die jüngste passende Übergabe und deren eigene Schwerpunkte. Der gemeinsame Kontext mehrerer Gemeinschaften ist in der Gesamtansicht lesbar.
- Ohne Erfassungsuhrzeit werden Einträge vom Bestätigungstag als „Am Übergabetag erfasst“ gezeigt. Spätere Tage zählt „Lage“ zur Zeit nach der Übergabe.
- Bis zur ersten bestätigten Übergabe zeigt „Lage“ die letzten sieben Kalendertage und den Hinweis „Keine bestätigte Übergabe“ ([[PBI-24 - Zwischendurch Dringlichkeit prüfen]]).

## Datenschutz

Schwerpunkte und Notiz sind intern. Sie können Bewertungen enthalten und gehen nur nach bewusster Auswahl in einen Ausgabestand. Das Feedback an den Entwickler enthält keine Daten anderer Eigentümer.

## Abweichungen vom WCS

- Gemeinschafts- und Vorgangsbezüge der Schwerpunkte sind unsere Ergänzung; im WCS sind Schwerpunkte freier Text.
- Nicht mit der Ausgabe an eine Vertretung verwechseln: Diese ist ein empfängerbezogener [[ENT-15 - Ausgabestand]].

## Offene Punkte

- **O-ENT14-1 (erledigt):** Entschieden am 22.11.2026 vom Produktverantwortlichen: Schwerpunkte sind freier Text wie im WCS, wahlweise mit Link auf einen Vorgang; dann gilt dessen Gemeinschaft.
- **O-ENT14-2 (erledigt 30.11.2026):** Jede Bestätigung erhält eine eigene Notiz nach [[DV-15 - Übergabe v1]]. Die Anzeige wählt den jüngsten relevanten Bestätigungszeitpunkt.
- **O-ENT14-3:** Gehört das Feedback an den Entwickler in die Übergabe (WCS) oder in ein eigenes [[ENT-17 - Produktfeedback]]?

## Herkunft und Anforderungen

WCS-Data-Dictionary vom 22.11.2026 (PRD 0.2 Abschnitt 7): Übergabe, Lagecheck, FR-W8, FR-A1 bis FR-A3. Unser [MVP-PRD](../02-MVP-PRD.md): B-FR-10, AT-B10. Regeln: [[DF-09 - Begrenzte Auswahl und Dringlichkeit]], [[DF-12 - Gemeinschaftstrennung]].

[[PBI-24 - Zwischendurch Dringlichkeit prüfen]], [[PBI-25 - Nächste Wochenarbeit vorbereiten]].

[[00 - Fachliches Domänenmodell]] · [[Product Backlog.base#Design Foundations|Entitätsnotes]]

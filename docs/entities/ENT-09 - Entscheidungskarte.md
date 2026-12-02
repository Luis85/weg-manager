---
type: Entity
id: ENT-09
status: entwurf
scope: mvp
category: bewegungsdaten
wcs: v1
date: 2026-11-22
---

# ENT-09 · Entscheidungskarte

## Zweck

Eine Entscheidung im Wochenlauf, die der Beirat über sein nächstes Vorgehen trifft. Die Karte bringt Kontext, bis zu vier echte Optionen mit Folgen, eine Empfehlung und einen Entwurf. Eine echte Option reicht. Die Wahl des Beirats heißt Entscheidung. Höchstens sieben reguläre Karten je Woche.

## Felder

[[DV-07 - Entscheidungskarte v1]] beschreibt die Vorlage aus PBI-15 und die persönliche Wahl aus PBI-16. Gruppe, Fälligkeit der Karte und Verarbeitung gehören zum späteren Ausbau der Entität.

| Feld | Schlüssel | Typ | Pflicht | Bedeutung und Regel |
| --- | --- | --- | --- | --- |
| Technische Identität | `id` | Text | P | `decision-card-<uuid>` nach [[docs/adr/0007-vault-data-access.md\|ADR 0007]]. Ersetzt die WCS-`id` „eindeutig je Lauf“. |
| Schema | `schema` | Text | P | `weg-manager.decision-card/v1`. Siehe [[DV-07 - Entscheidungskarte v1]]. |
| Gemeinschaft | `community_id` | Text | P | WCS `gemeinschaft`. Eine Gemeinschaft je Karte. |
| Vorgang | `matter_ids` | Liste | P | WCS `nr` (ein Vorgang). Bei uns ein oder mehrere Vorgänge derselben Gemeinschaft (O-ENT09-1, entschieden). |
| Gruppe | `group` | Text | P | WCS `gruppe`, z. B. Leiter, Frist, ETV. Anlass der Karte. |
| Titel | `title` | Text | P | WCS `titel`. Die Frage. |
| Kontext | `context` | Text | O | WCS `kontext`. Zwei bis vier Sätze, ohne Privatdaten, mit Quellenbezug. |
| Fällig | `due_on` | Datum | O | WCS `faellig`. Entscheidungsfrist. |
| Optionen | `option_1_*` bis `option_4_*` | Text | O | WCS `optionen`. In v1 flache Slots `option_1_*` bis `option_4_*` mit Bezeichnung, optionalem Detail und Folgen. |
| Empfehlung | `recommendation` | Text | O | WCS `empfehlung`. Optional, solange der Entwurf vorbereitet wird. Eine gesetzte Empfehlung verweist auf den Slot einer ausgearbeiteten Option. |
| Entwurf | `draft` | Text | O | WCS `entwurf`. Bearbeitbarer Empfehlungsentwurf, initial aus dem nächsten Schritt des Vorgangs. Folgearbeit ist in [[ENT-10 - Nachrichtenentwurf]] beschrieben. |
| Quellen des Kontexts | `context_source_ids` | Liste | O | Bezüge zu Quellen derselben Gemeinschaft und der verknüpften Vorgänge. |
| Quellen der Empfehlung | `recommendation_source_ids` | Liste | O | Eigene Quellenbezüge für die Empfehlung. |
| Unsicherheit | `uncertainty` | Text | O | Bearbeitbarer Hinweis auf fehlende Nachweise und offene Punkte. |
| Beschlussentwurf | `resolution_draft` | Text | O | Möglicher Wortlaut für einen späteren Beschluss. |
| Beschlussnachweis | `resolution_source_id` | Text | O | Verweis auf eine Quelle für einen vorhandenen Beschluss. |
| Status | `status` | Text | P | WCS `status`. Kartenstatus (siehe Wertelisten). |
| Wahl | `choice` | Text | O | WCS `wahl`. Der Beirat wählt den Slot einer ausgearbeiteten Option ausdrücklich. Pflicht bei der Bestätigung. |
| Notiz | `note` | Text | O | WCS `notiz`. Freiwillige Kontextnotiz zur bestätigten Wahl. |
| Bestätigt am | `decided_at` | Text | O | UTC-Zeitpunkt der letzten Bestätigung im ISO-8601-Format. |
| Prüfzeitpunkt | `review_on` | Datum | O | Lokaler Kalendertag. Beim Vertagen Pflicht, vorgeschlagen wird der erste Tag der nächsten Woche. |
| Abgeschickt | `submitted` | Checkbox | A | WCS `abgeschickt`. Die Entscheidung ist zur Verarbeitung abgegeben. |
| Verarbeitet | `processed` | Checkbox | A | WCS `verarbeitet`. Folgearbeit ist erzeugt. |
| Überholt | `superseded` | Checkbox | O | Unsere Ergänzung: Folgetexte einer geänderten Entscheidung sind prüfbedürftig. |

## Folgearbeit und Rücknahme

PBI-17 bereitet Folgearbeit auf ausdrückliche Aktion in „Woche“ vor. Ein Bestätigungsstand trägt zusätzlich zum UTC-Zeitpunkt eine fortlaufende Nummer. Die Karte kann ausdrücklich zurückgenommen werden. Frühere Folgearbeit wird beim Wiederöffnen prüfbedürftig, bei neuer Bestätigung oder Rücknahme überholt. Die früheren Notizen bleiben als Historie erhalten.

## Wertelisten

**Kartenstatus (geschlossen, WCS):** offen (`open`), entschieden (`decided`), vertagt (`deferred`), geparkt (`parked`). Unser bisheriger Stand „bestätigt“ entspricht „entschieden“. Das Plugin ergänzt zurückgenommen (`withdrawn`).

## Beziehungen

Bezieht sich auf Vorgänge derselben Gemeinschaft. Kann mehrere passende Nachrichtenentwürfe und konkrete To-dos begründen (`ToDo.karteId`). Bei Eskalationen der Woche bleibt die Freigabe je betroffenem Vorgang über [[DV-14 - Eskalationsentscheidung v1]] nachvollziehbar. Eine Karte der Gruppe ETV kann einen Beschluss vorbereiten, ist aber keiner.

[[ENT-01 - Gemeinschaft]], [[ENT-04 - Vorgang]], [[ENT-07 - Quelle]], [[ENT-10 - Nachrichtenentwurf]], [[ENT-12 - To-do]], [[ENT-13 - Eskalation]], [[ENT-25 - Beschluss]], [[ENT-33 - Vorbereitete Aktion]].

## Regeln und Lebenszyklus

- Höchstens sieben reguläre Karten je Woche; dringender Überlauf bleibt sichtbar ([[K-05 - Sieben reguläre Entscheidungen mit sichtbarem Überlauf]], [[DF-09 - Begrenzte Auswahl und Dringlichkeit]]).
- Bis zu vier echte Optionen mit Folgen. Ein Entwurf darf noch keine ausgearbeitete Option enthalten.
- Die Entscheidung ist ein interner Arbeitsschritt: kein Versand, kein Auftrag, keine Zahlung, kein Gemeinschaftsbeschluss ([[DF-01 - Beiratsarbeit und Befugnis]], [[DF-15 - Entscheidungskarte und Beschluss]]).
- Wiederholte Verarbeitung erzeugt keine doppelte Folgearbeit ([[DF-07 - Wahl, Entwurf und Versand]]).
- Eine Änderung der Entscheidung macht alte Folgetexte prüfbedürftig, verändert aber keinen bereits dokumentierten Versand rückwirkend.
- PBI-16 unterstützt die ausdrückliche Bestätigung, das Vertagen und das Wiederöffnen. Die Auswahl kann mehrere vorbereitete Karten bestätigen und meldet das Ergebnis je Karte. Jede Bestätigung erfasst Wahl, optionale Kontextnotiz und Zeitpunkt auf derselben Karte wie Gemeinschaft und Vorgänge.
- Eine vertagte Karte kommt am Prüfdatum wieder für die Auswahl infrage. Der Bearbeitungsstand der Vorgänge bleibt bestehen. Beim Wiederöffnen bleiben die Angaben der letzten Bestätigung bis zur nächsten Bestätigung gespeichert.

## Datenschutz

Für die interne Versammlungsvorlage nach [[PBI-35 - Versammlungsvorlage vorbereiten]] kann der Beirat Entscheidungskarten einer Gemeinschaft bewusst auswählen. Anlass, Optionen, Empfehlung und Quellen werden gemäß [[DV-18 - Berichte und Versammlungsvorlagen v1]] lesbar zusammengestellt. Ein Beschlussentwurf bleibt als vorgeschlagener Wortlaut gekennzeichnet. Die Entscheidungskarte und ihre Nachweise behalten ihre Rolle im Vorgang.

Kontext, Optionen und Entwurf enthalten keine Daten anderer Eigentümer. Bewertungen wie „nicht eingehalten“ oder Eskalationsstufen erscheinen auf der Karte nur für Beirat und Vertretung.

## Abweichungen vom WCS

- Technische `id` statt einer je Lauf eindeutigen Kennung: Die Karte bleibt über Läufe hinweg dieselbe.
- Mehrere Vorgänge je Karte statt höchstens einem `nr`.
- „Überholt“ ist unsere Ergänzung.
- Diese Entität ist von den Produktentscheidungsnotes unter `docs/decisions` zu unterscheiden.

## Offene Punkte

- **O-ENT09-1 (erledigt):** Entschieden am 22.11.2026 vom Produktverantwortlichen: Eine Karte darf mehrere Vorgänge derselben Gemeinschaft bündeln, etwa die Eskalationen der Woche. Abweichung vom WCS.
- **O-ENT09-2 (erledigt):** Entschieden am 22.11.2026 vom Produktverantwortlichen: sieben reguläre Karten plus sichtbarer dringender Überlauf ([[K-05 - Sieben reguläre Entscheidungen mit sichtbarem Überlauf]]). Dringendes wird nie versteckt. Abweichung vom WCS.
- **O-ENT09-3 (erledigt):** Entschieden am 29.11.2026 vom Produktverantwortlichen. Bis zu vier Optionen stehen in flachen Obsidian-Properties. Jede echte Option hat Folgen. Eine echte Option reicht. [[DV-07 - Entscheidungskarte v1]] beschreibt die Felder.
- **O-ENT09-4 (erledigt):** Entschieden am 29.11.2026 vom Produktverantwortlichen. Vertagen braucht einen Prüfzeitpunkt und schlägt die nächste Woche vor. Parken bleibt terminlos und folgt später.

## Herkunft und Anforderungen

WCS-Data-Dictionary vom 22.11.2026 (PRD 0.2 Abschnitt 7): Entscheidungskarte, FR-W2, FR-W3, Kartenstatus. Unser [MVP-PRD](../02-MVP-PRD.md): B-FR-06, B-FR-07, B-FR-09, AT-B06, AT-B07. Regeln: [[DF-01 - Beiratsarbeit und Befugnis]], [[DF-07 - Wahl, Entwurf und Versand]], [[DF-09 - Begrenzte Auswahl und Dringlichkeit]], [[DF-15 - Entscheidungskarte und Beschluss]]. Entscheidung: [[K-05 - Sieben reguläre Entscheidungen mit sichtbarem Überlauf]].

[[PBI-14 - Entscheidungsauswahl und Überlauf prüfen]], [[PBI-15 - Eine Entscheidungsvorlage prüfen]], [[PBI-16 - Wahl mit Kontextnotiz bestätigen]], [[PBI-17 - Folgearbeit aus Entscheidungen vorbereiten]], [[PBI-22 - Eskalationen begrenzen oder aussetzen]].

[[00 - Fachliches Domänenmodell]] · [[Product Backlog.base#Design Foundations|Entitätsnotes]]

---
type: Entity
id: ENT-11
status: entwurf
scope: mvp
category: bewegungsdaten
wcs: keine
date: 2026-11-22
---

# ENT-11 · Versanddokumentation

## Zweck

Der ausdrücklich erfasste tatsächliche menschliche Versand einer bestimmten Nachricht. Das WCS führt den Versand nicht als eigenes Objekt. Er erscheint als [[ENT-06 - Verlaufseintrag]] am Vorgang, als `Eskalation.letzterSchritt` und als erledigtes To-do.

## Felder

Die Dateiverträge [[DV-11 - Versandbeleg v1]] und [[DV-12 - Versandkorrektur v1]] beschreiben die beiden Notiztypen.

| Feld | Schlüssel | Typ | Pflicht | Bedeutung und Regel |
| --- | --- | --- | --- | --- |
| Technische Identität | `id` | Text | P | Stabile ID `dispatch-<uuid>`. |
| Schema | `schema` | Text | P | `weg-manager.dispatch/v1`. |
| Versanddatum | `sent_on` | Datum | P | Kalendertag des tatsächlichen Versands. |
| Kanal | `channel` | Text | P | Mail, Brief, Portal, Telefon oder sonstiger Kanal. |
| Empfänger | `recipient_label`, `recipient_id` | Text | P/O | Gespeicherte Bezeichnung und beim Sammelentwurf dessen bestätigte Kontakt-ID. Bei Eigentümerinformationen steht der ausdrücklich benannte Verteiler. |
| Versandte Fassung | `text`, `text_de`, `text_en` | Text | P | Momentaufnahme. Sammelentwürfe speichern den Wortlaut in `text`. Eigentümerinformationen speichern die ausdrücklich gewählten Sprachfassungen. |
| Entwurf | `message_bundle_id`, `owner_information_id` | Text | P | Genau eine Vorlage des Belegs. |
| Gemeinschaft | `community_id` | Text | P | Genau eine Gemeinschaft. |
| Vorgänge | `matter_ids` | Liste | O | Betroffene Vorgänge derselben Gemeinschaft. |
| Anlagen | `attachment_paths` | Liste | O | Anlagenpfade aus der bestätigten Vorschau. |
| Nachrichtenreferenz und Bemerkung | `message_ref`, `note` | Text | O | Freiwillige Referenz und Bemerkung zum manuellen Versand. |
| Früherer Versand | `resend_of_id` | Text | O | Verweis auf den früheren Beleg beim erneut dokumentierten tatsächlichen Versand. |

Der Beirat erfasst den Versand ausdrücklich. Ein Korrekturvermerk ist ein eigener Datensatz und verweist über `dispatch_id` auf den berichtigten Beleg.

## Beziehungen

Ein Versandbeleg verweist auf die Vorlage. „Postausgang“ und die Verläufe aller verknüpften Vorgänge lesen denselben Beleg. Korrekturvermerke werden am Original angezeigt. Der Beirat kann einen Beleg über [[DV-13 - Eskalationszuordnung v1]] als Zeitanker für eine bestimmte Verwaltungszusage einordnen.

[[ENT-06 - Verlaufseintrag]], [[ENT-10 - Nachrichtenentwurf]], [[ENT-12 - To-do]], [[ENT-13 - Eskalation]].

## Regeln und Lebenszyklus

- Nur eine ausdrückliche Nutzeraktion dokumentiert den tatsächlichen Versand ([[DF-07 - Wahl, Entwurf und Versand]]).
- Versand bestätigt weder Zustellung noch Antwort oder Erfüllung.
- Die Eskalationsprüfung nutzt den Versandtag eines ausdrücklich zugeordneten tatsächlichen Belegs und den tatsächlich kommunizierten Antworttermin ([[DF-05 - Eskalationsleiter und Fristen]]).
- Eine Korrektur des lokalen Eintrags ruft die Nachricht nicht zurück.

## Datenschutz

Empfängerangaben sind personenbezogen. Bei Eigentümern wird der Verteiler genannt, keine einzelnen Adressen.

## Abweichungen vom WCS

Das WCS kennt keine eigene Versanddokumentation. Die Note ist unsere eigenständige Ergänzung und hält die tatsächlich versandte Fassung fest.

## Offene Punkte

- **O-ENT11-1 (erledigt 29.11.2026):** Ein eigener Versandbeleg je tatsächlichem Versand, bestätigt vom Produktverantwortlichen in [[PBI-20 - Tatsächlichen Versand dokumentieren]].
- **O-ENT11-2 (erledigt 29.11.2026):** Die Vorgangsverläufe zeigen denselben verknüpften Beleg. Korrekturvermerke bleiben eigene Notizen.

## Herkunft und Anforderungen

WCS-Data-Dictionary vom 22.11.2026 (PRD 0.2 Abschnitt 7): VerlaufEintrag, `Eskalation.letzterSchritt`, FR-W12, NFR-1. Unser [MVP-PRD](../02-MVP-PRD.md): B-FR-08, B-FR-09, AT-B08, AT-B09. Regeln: [[DF-05 - Eskalationsleiter und Fristen]], [[DF-07 - Wahl, Entwurf und Versand]].

[[PBI-20 - Tatsächlichen Versand dokumentieren]], [[PBI-21 - Begründeten Eskalationsschritt prüfen]].

### Erweiterung für den geplanten Gmail-Versand

[[PBI-44 - Geprüfte E-Mails über Gmail versenden]] kann später zusätzlich zur manuellen Erfassung einen Dienstnachweis nach ausdrücklicher menschlicher Versandaktion liefern. Herkunft des Nachweises, Dienstreferenz und bekannter Ergebnisstand müssen vom manuellen Eintrag sowie von Zustellung und Lesen unterscheidbar bleiben. Ein unklarer Ausgang wird nicht in Erfolg umgedeutet. Details nach [[DF-24 - Bestätigter Dienstversand und unklarer Ausgang]]; kein bereits bestehendes Integrationsschema.

[[00 - Fachliches Domänenmodell]] · [[Product Backlog.base#Design Foundations|Entitätsnotes]]

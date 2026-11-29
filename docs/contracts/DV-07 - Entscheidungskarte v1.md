---
type: FileContract
id: DV-07
contract: weg-manager.decision-card/v1
status: gültig
entities:
  - "[[docs/entities/ENT-09 - Entscheidungskarte]]"
  - "[[docs/entities/ENT-07 - Quelle]]"
requirements:
  - "[[PBI-15 - Eine Entscheidungsvorlage prüfen]]"
  - "[[PBI-16 - Wahl mit Kontextnotiz bestätigen]]"
  - "[[PBI-17 - Folgearbeit aus Entscheidungen vorbereiten]]"
---

# DV-07 · Dateivertrag Entscheidungskarte (`weg-manager.decision-card/v1`)

Eine Karte enthält die Vorlage für die persönliche Vorgehensentscheidung des Beirats. Der erste Speichervorgang in „Woche“ legt eine Markdown-Notiz unter `<rootFolder>/Entscheidungskarten/` an. Die Ansicht findet die Karte über die Vorgangs-ID wieder. Bei mehreren vorhandenen Karten für denselben Vorgang zeigt sie einen Konflikt an.

## Beispiel

```yaml
---
schema: weg-manager.decision-card/v1
id: decision-card-2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6d
community_id: community-00000000-0000-4000-8000-000000000001
matter_ids:
  - matter-00000000-0000-4000-8000-000000000001
title: Wie soll der Beirat zur Beleuchtung nachfassen?
context: Der Termin für den Austausch der Lampe fehlt.
context_source_ids:
  - source-00000000-0000-4000-8000-000000000001
uncertainty: Eine Antwort aus dem Portal ist noch ungeprüft.
option_1_label: Termin schriftlich erfragen
option_1_consequences: Sobald die Antwort vorliegt, kann der Beirat den Termin einplanen.
recommendation: option_1
recommendation_source_ids:
  - source-00000000-0000-4000-8000-000000000001
draft: Bitte teile uns den geplanten Termin für den Austausch mit.
status: open
---
```

## Schlüssel

| Schlüssel | Obsidian-Typ | Regel |
| --- | --- | --- |
| `schema`, `id` | Text | Schema wie oben, stabile ID `decision-card-<uuid>`. |
| `community_id` | Text | Pflicht. ID der Gemeinschaft. |
| `matter_ids` | Liste | Pflicht. Mindestens eine Vorgangs-ID. Im ersten Schnitt erzeugt die Ansicht die Karte aus genau einem Vorgang der Gemeinschaft. |
| `title` | Text | Pflicht. Titel der Vorlage und Grundlage des Dateinamens. |
| `status` | Text | Pflicht. `open`, `decided`, `deferred`, `parked` oder `withdrawn`. Neue Karten starten mit `open`. |
| `context`, `uncertainty` | Text | Optional. Sachverhalt und offene Nachweise. Der Startkontext stammt aus Thema und Ergebnis des Vorgangs. |
| `context_source_ids`, `recommendation_source_ids` | Liste | Optional. IDs der Quellen für den jeweiligen Abschnitt. |
| `option_1_label` bis `option_4_label` | Text | Bezeichnung je belegtem Slot. |
| `option_1_detail` bis `option_4_detail` | Text | Optionales Detail je Slot. |
| `option_1_consequences` bis `option_4_consequences` | Text | Folgen je belegtem Slot. |
| `recommendation` | Text | Optional. `option_1` bis `option_4`, je nach ausgearbeiteter Option. |
| `draft` | Text | Optional. Bearbeitbarer Empfehlungsentwurf. Ausgangspunkt kann der nächste Schritt am Vorgang sein. |
| `resolution_draft` | Text | Optional. Wortlaut für einen möglichen Beschluss. |
| `resolution_source_id` | Text | Optional. ID der Quelle, die den vorhandenen Beschluss belegt. |
| `choice` | Text | Slot `option_1` bis `option_4`. Pflicht bei der Bestätigung. |
| `note` | Text | Freiwillige Kontextnotiz zur letzten bestätigten Wahl. |
| `decided_at` | Text | Vollständiger UTC-Zeitpunkt der letzten Bestätigung im ISO-8601-Format, etwa `2026-11-29T13:15:00.000Z`. |
| `review_on` | Datum | Lokaler Kalendertag für die vertagte Karte. Ein neuer Prüfzeitpunkt liegt nach dem heutigen Tag. |
| `confirmation_revision` | Zahl | Bestätigungsnummer, wird bei jeder neuen Bestätigung erhöht. Fehlend bei Karten vor PBI-17. |

## Lese- und Schreibregeln

- Ein belegter Optionsslot enthält eine Bezeichnung und Folgen. Leere Slots bleiben leer. Ein Entwurf darf ohne fertige Option gespeichert werden. Die Ansicht weist darauf hin.
- Neue Quellenbezüge wählen Quellen derselben Gemeinschaft, die zu einem beteiligten Vorgang gehören. Fehlende und ungeprüfte Nachweise bleiben in der Ansicht sichtbar. Das ist keine Prüfung der Wirksamkeit eines Beschlusses.
- Beim Bearbeiten vergleicht das Plugin die geladenen Properties mit dem aktuellen Stand der Notiz und meldet kollidierende Änderungen. Fremde Properties und der Notiztext bleiben erhalten.
- Die Bestätigung schreibt den gewählten Optionsslot, die optionale Kontextnotiz, den UTC-Zeitpunkt und den Status `decided` gemeinsam. Gemeinschaft und Vorgänge stehen bereits auf derselben Karte. Sie werden gegen die beim Öffnen geladene Zuordnung geprüft.
- Die Sammelaktion schreibt jede ausgewählte Karte einzeln und meldet das Ergebnis je Karte. Sie löst keinen Versand und keine Folgearbeit aus.
- Vertagen schreibt `status: deferred` und `review_on`. Am Prüfdatum wird die Karte wieder für die Auswahl berücksichtigt. Der zugehörige Vorgang behält seinen Bearbeitungsstand.
- Wiederöffnen setzt eine entschiedene Karte auf `open`. Die Angaben der letzten Bestätigung einschließlich des Wortlauts der gewählten Option bleiben bis zur nächsten ausdrücklichen Bestätigung erhalten. Vertagte Karten bleiben bis zum vorgesehenen Prüfdatum terminiert. Vorlagen aus PBI-15 bleiben ohne die neuen Properties lesbar.
- PBI-17 nimmt eine bestätigte Wahl ausdrücklich zurück. Der Bestätigungsstand bleibt nachvollziehbar. Eine zurückgenommene Karte kann der Beirat erneut ausdrücklich entscheiden. Folgearbeit verweist auf die Bestätigungsnummer, den Zeitpunkt und die Wahl. Der Prüfstand ergibt sich aus der aktuellen Karte. Siehe [[DV-04 - To-do v1]] und [[DV-08 - Nachrichtenentwurf v1]].

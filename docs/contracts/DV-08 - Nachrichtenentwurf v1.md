---
type: FileContract
id: DV-08
contract: weg-manager.message-draft/v1
status: gültig
entities:
  - "[[docs/entities/ENT-10 - Nachrichtenentwurf]]"
  - "[[docs/entities/ENT-09 - Entscheidungskarte]]"
requirements:
  - "[[PBI-17 - Folgearbeit aus Entscheidungen vorbereiten]]"
---

# DV-08 · Dateivertrag Nachrichtenentwurf (`weg-manager.message-draft/v1`)

In „Woche“ kann der Beirat die Folgearbeit einer bestätigten Entscheidung zunächst prüfen und dann ausdrücklich anlegen. Ein Nachrichtenentwurf ist eine eigene Markdown-Notiz in `<Wurzelordner>/Nachrichtenentwürfe/`. Sie verweist auf die tatsächlich gewählte Option und einen ausdrücklich ausgewählten Empfänger derselben Gemeinschaft.

## Beispiel

```yaml
---
schema: weg-manager.message-draft/v1
id: message-draft-2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6d
title: Angebot prüfen
community_id: community-00000000-0000-4000-8000-000000000001
decision_card_id: decision-card-00000000-0000-4000-8000-000000000001
decision_confirmed_at: 2026-11-29T13:15:00.000Z
decision_revision: 1
decision_choice: option_2
matter_ids:
  - matter-00000000-0000-4000-8000-000000000001
recipient_ids:
  - contact-00000000-0000-4000-8000-000000000001
---
Bitte lege das Angebot zur Prüfung vor.
```

## Schlüssel

| Schlüssel | Obsidian-Typ | Regel |
| --- | --- | --- |
| `schema`, `id` | Text | Schema wie oben, stabile ID `message-draft-<uuid>`. |
| `title` | Text | Titel des Entwurfs und Grundlage des Dateinamens. |
| `community_id` | Text | Eine Gemeinschaft. |
| `decision_card_id` | Text | ID der auslösenden Entscheidungskarte ([[DV-07 - Entscheidungskarte v1]]). |
| `decision_confirmed_at` | Text | UTC-Zeitpunkt des Bestätigungsstands. |
| `decision_revision` | Zahl | Nummer der Bestätigung. Ältere Karten ohne Nummer zählen als `0`. |
| `decision_choice` | Text | Kennung der ausdrücklich gewählten Option. |
| `matter_ids` | Liste | Vorgänge der Entscheidung. |
| `recipient_ids` | Liste | Im ersten Schnitt genau eine ausgewählte aktive, nicht private Kontakt-ID mit Rolle in derselben Gemeinschaft ([[DV-02 - Kontakt v1]]). |

## Lese- und Schreibregeln

- Der bestätigte Vorschautext steht im Notiztext. Die Anwendung übernimmt einen Empfehlungsentwurf als Vorschlag, wenn die tatsächliche Wahl der Empfehlung entspricht. Andernfalls kann das Detail der gewählten Option als Vorschlag dienen. Fehlt es, beginnt der Nachrichtentext leer. Die interne Kontextnotiz bleibt in der Entscheidung und im To-do.
- Die Identität des Entwurfs ist vom Dateinamen unabhängig. Die Vorbereitung verwendet den vorhandenen Entwurf erneut, wenn Entscheidung, Bestätigungsstand und Empfänger übereinstimmen. Der bereits gespeicherte Notiztext bleibt dabei erhalten.
- Die Ansicht berechnet den Prüfstand aus der Entscheidung. Wiederöffnen macht die aktuelle Folgearbeit prüfbedürftig. Eine neue Bestätigung oder ausdrückliche Rücknahme macht frühere Folgearbeit überholt.
- Entwurf und Versand sind getrennte Vorgänge. Die Notiz dokumentiert den vorbereiteten Text. Die tatsächlich gesendete Fassung gehört zur separaten Versanddokumentation.
- PBI-18 verknüpft ausgewählte aktuelle Einzelentwürfe mit einem eigenen Sammelentwurf ([[DV-09 - Sammelentwurf v1]]). Die Einzelentwürfe bleiben als Herkunft erhalten.

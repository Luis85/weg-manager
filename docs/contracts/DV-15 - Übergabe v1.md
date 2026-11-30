---
type: FileContract
id: DV-15
contract: weg-manager.handover/v1
status: gültig
entities:
  - "[[docs/entities/ENT-14 - Übergabe]]"
  - "[[docs/entities/ENT-01 - Gemeinschaft]]"
  - "[[docs/entities/ENT-04 - Vorgang]]"
requirements:
  - "[[PBI-25 - Nächste Wochenarbeit vorbereiten]]"
---

# DV-15 · Dateivertrag Übergabe (`weg-manager.handover/v1`)

Jede in „Woche“ bestätigte Übergabe hat eine eigene Markdown-Notiz in `<Wurzelordner>/Übergaben/`. Sie hält die Schwerpunkte und den Kontext für den Wiedereinstieg fest.

## Beispiel

```yaml
---
schema: weg-manager.handover/v1
id: handover-00000000-0000-4000-8000-000000000001
title: Übergabe 2026-11-30
ended_on: 2026-11-30
confirmed_at: 2026-11-30T14:30:00.000Z
flow: week
confirmed: true
community_ids:
  - community-00000000-0000-4000-8000-000000000001
focus_1: Rückmeldung zur Beleuchtung prüfen
focus_1_community_id: community-00000000-0000-4000-8000-000000000001
focus_1_matter_id: matter-00000000-0000-4000-8000-000000000001
---
Zur nächsten Prüfung liegt die Rückmeldung im Vorgang.
```

| Schlüssel | Typ | Regel |
| --- | --- | --- |
| `schema`, `id` | Text | Schema wie oben, stabile ID `handover-<uuid>`. |
| `title` | Text | Titel der Notiz. |
| `ended_on` | Datum | Lokaler Bestätigungstag in Europe/Berlin. |
| `confirmed_at` | Text | Bestätigungszeitpunkt in UTC. |
| `flow` | Text | `week`. |
| `confirmed` | Checkbox | `true` für eine bestätigte Übergabe. |
| `community_ids` | Liste | Betroffene Gemeinschaften nach [[DV-01 - Gemeinschaft v1]]. |
| `focus_1` bis `focus_3` | Text, optional | Ein Schwerpunkt pro belegtem Slot. |
| `focus_1_community_id` bis `focus_3_community_id` | Text | Gemeinschaft je belegtem Slot. Ein verknüpfter Vorgang bestimmt seine Gemeinschaft. |
| `focus_1_matter_id` bis `focus_3_matter_id` | Text, optional | Vorgang derselben Gemeinschaft nach [[DV-03 - Vorgang v1]]. |
| Notiztext | Text, optional | Kontext für den Wiedereinstieg. |

## Bestätigung und Auswahl

Eine Übergabe enthält einen Schwerpunkt oder Kontext und mindestens eine Gemeinschaft. Ohne Vorgang gibt der Beirat die Gemeinschaft des Schwerpunkts ausdrücklich an. Frühere Bestätigungen stehen in ihren eigenen Notizen.

„Lage“ und „Woche“ wählen die jüngste bestätigte Übergabe nach `confirmed_at`. Bei ausgewählter Gemeinschaft kommt die jüngste passende Übergabe mit deren Schwerpunkten zur Anzeige. Gemeinsamer Kontext mehrerer Gemeinschaften erscheint in der Gesamtansicht. Vorschläge für weitere Entscheidungen berücksichtigen die verknüpften Schwerpunkte der gewählten Gemeinschaft im regulären Gesamtbudget. Dringliche Vorgänge erscheinen vorrangig.

„Lage“ ordnet Verlaufseinträge anhand ihres Erfassungstags ein. Einträge vom `ended_on` erscheinen als „Am Übergabetag erfasst“. Einträge späterer Kalendertage erscheinen unter „Nach der Übergabe“.

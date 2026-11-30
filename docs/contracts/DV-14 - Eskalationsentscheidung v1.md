---
type: FileContract
id: DV-14
contract: weg-manager.escalation-decision/v1
status: gültig
entities:
  - "[[docs/entities/ENT-04 - Vorgang]]"
  - "[[docs/entities/ENT-13 - Eskalation]]"
requirements:
  - "[[PBI-22 - Eskalationen begrenzen oder aussetzen]]"
---

# DV-14 · Dateivertrag Eskalationsentscheidung (`weg-manager.escalation-decision/v1`)

Die Notiz dokumentiert eine interne Freigabe oder Pause für genau eine Verwaltungszusage. Die Aktion erfolgt ausdrücklich in „Woche → Nachhalten“. Die Notiz liegt unter `<Wurzelordner>/Eskalationsentscheidungen/`.

## Beispiel

```yaml
---
schema: weg-manager.escalation-decision/v1
id: escalation-decision-00000000-0000-4000-8000-000000000001
title: Angebot liegt zur Prüfung vor
community_id: community-00000000-0000-4000-8000-000000000001
matter_id: matter-00000000-0000-4000-8000-000000000001
action: pause
week_of: 2026-11-23
recorded_at: 2026-11-29T10:00:00.000Z
reason: Der Beirat erwartet ergänzende Unterlagen.
resume_on: 2026-12-06
---
```

| Schlüssel | Typ | Regel |
| --- | --- | --- |
| `schema`, `id` | Text | Schema wie oben, stabile ID `escalation-decision-<uuid>`. |
| `title` | Text | Bezeichnung der Verwaltungszusage bei der Entscheidung. |
| `community_id`, `matter_id` | Text | Gemeinschaft und [[DV-03 - Vorgang v1]]. |
| `action` | Text | `weekly_approval` (Wochenfreigabe), `acute_approval` (akute Einzelfreigabe) oder `pause`. |
| `week_of` | Datum | Erster Tag der konfigurierten Arbeitswoche zum Zeitpunkt der Entscheidung. |
| `recorded_at` | Text | UTC-Zeitpunkt der Entscheidung. |
| `batch_id` | Text | Gemeinsame Kennung `escalation-batch-<uuid>` der zugleich freigegebenen Fälle einer Gemeinschaft, bei der Wochenfreigabe. |
| `supersedes_id` | Text, optional | Zuvor geltende Eskalationsentscheidung desselben Vorgangs. |
| `stage` | Text | Freigegebener Vorschlag (`ask_for_date`, `request_reply`, `formal_follow_up` oder `report`). |
| `evidence_digest` | Text | Prüfsumme des relevanten geprüften Stands, bei Freigaben. |
| `dispatch_id` | Text, optional | Versandbeleg, auf dem der freigegebene Vorschlag beruht. |
| `suggested_reply_on` | Datum, optional | Bei Freigabe festgehaltener Vorschlag für einen künftig zu kommunizierenden Antworttermin. |
| `reason` | Text | Begründung, bei akuter Einzelfreigabe und Pause. |
| `resume_on` | Datum | Erster Kalendertag für die erneute Prüfung, bei einer Pause. |

Jede ausdrückliche Entscheidung bleibt im Vorgangsverlauf nachvollziehbar. Eine Wochenfreigabe fasst ausgewählte Vorgänge derselben Gemeinschaft zusammen. Die akute Einzelfreigabe hält ihren Grund fest. Die jeweils geltende Freigabe bezieht sich auf die aktuelle Arbeitswoche, den geprüften Schritt und seinen Quellenstand. Nach einer Änderung dieses Stands ist erneut zu prüfen und freizugeben.

Die Pause gilt bis zum Tag vor `resume_on`. Ab diesem Datum ist eine neue Prüfung möglich. Kritische Fristen bleiben während der Pause sichtbar. Der nächste Vorschlag ergibt sich erneut aus der Beleglage. Der tatsächliche Versand steht im [[DV-11 - Versandbeleg v1]] und seine Einordnung in [[DV-13 - Eskalationszuordnung v1]].

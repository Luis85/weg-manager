---
type: FileContract
id: DV-13
contract: weg-manager.escalation-assignment/v1
status: gültig
entities:
  - "[[docs/entities/ENT-04 - Vorgang]]"
  - "[[docs/entities/ENT-11 - Versanddokumentation]]"
  - "[[docs/entities/ENT-13 - Eskalation]]"
requirements:
  - "[[PBI-21 - Begründeten Eskalationsschritt prüfen]]"
---

# DV-13 · Dateivertrag Eskalationszuordnung (`weg-manager.escalation-assignment/v1`)

Eine Eskalationszuordnung dokumentiert, welchen Schritt ein Versandbeleg für eine Verwaltungszusage belegt. Der Beirat speichert ihn ausdrücklich in „Woche“ unter „Nachhalten“. Die Notiz liegt unter `<Wurzelordner>/Eskalationszuordnungen/`.

## Beispiel

```yaml
---
schema: weg-manager.escalation-assignment/v1
id: escalation-assignment-00000000-0000-4000-8000-000000000001
title: Angebot liegt zur Prüfung vor
community_id: community-00000000-0000-4000-8000-000000000001
matter_id: matter-00000000-0000-4000-8000-000000000001
dispatch_id: dispatch-00000000-0000-4000-8000-000000000001
stage: request_reply
response_due_on: 2026-11-30
---
```

| Schlüssel | Typ | Regel |
| --- | --- | --- |
| `schema`, `id` | Text | Schema wie oben, stabile ID `escalation-assignment-<uuid>`. |
| `title` | Text | Bezeichnung der Verwaltungszusage bei der Zuordnung. |
| `community_id` | Text | Gemeinschaft von Vorgang und Versandbeleg. |
| `matter_id` | Text | Betroffene Verwaltungszusage nach [[DV-03 - Vorgang v1]]. |
| `dispatch_id` | Text | Tatsächlicher [[DV-11 - Versandbeleg v1]] mit Verweis auf diesen Vorgang. |
| `stage` | Text | `ask_for_date` (Termin erfragen), `request_reply` (Antworttermin vorschlagen), `formal_follow_up` (förmlich nachfassen) oder `not_escalation` (kein Eskalationsschritt). |
| `response_due_on` | Datum, optional | Im Eskalationsschritt tatsächlich kommunizierter Antworttermin, frühestens am Versandtag. Bei `not_escalation` bleibt das Feld leer. |

Pro Versandbeleg und Vorgang kann eine Zuordnung bestehen. Bei einem Sammelversand lassen sich die betroffenen Zusagen einzeln zuordnen. Der Beirat kann auch ältere Belege zuordnen und die eigene Einordnung berichtigen. Der ursprüngliche Versandbeleg ist unabhängig davon lesbar.

Die Einordnung „Kein Eskalationsschritt“ hält gewöhnliche Nachrichten im sichtbaren Versandverlauf. Für den nächsten Vorschlag zählt der jüngste relevante Beleg. Ein neuerer, noch ungeklärter Beleg erfordert zuerst die Einordnung durch den Beirat.

Ein kommunizierter Antworttermin gilt bis einschließlich des eingetragenen Kalendertags. Eine versandte Terminanfrage ohne Antworttermin kann ab sieben Kalendertagen nach Versand erneut geprüft werden. In Stufe zwei oder drei bleibt ein fehlender Antworttermin ein Klärungsbedarf. Die 14 und zehn Tage helfen beim Entwurf künftig zu kommunizierender Antworttermine. Die Stufe „für Bericht/ETV vormerken“ bleibt ein interner Vorschlag.

Interne Freigaben und Pausen aus „Woche → Nachhalten“ verwenden den Dateivertrag [[DV-14 - Eskalationsentscheidung v1]].

Nach einer ausdrücklich akzeptierten neuen Zusage verwendet die erneute Prüfung Versandtage nach dem Annahmetag aus [[DV-03 - Vorgang v1]]. Frühere kommunizierte Antworttermine bleiben im Vorgangsverlauf am ursprünglichen Beleg sichtbar.

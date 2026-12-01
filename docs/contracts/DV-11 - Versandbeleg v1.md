---
type: FileContract
id: DV-11
contract: weg-manager.dispatch/v1
status: gültig
entities:
  - "[[docs/entities/ENT-11 - Versanddokumentation]]"
  - "[[docs/entities/ENT-10 - Nachrichtenentwurf]]"
requirements:
  - "[[PBI-20 - Tatsächlichen Versand dokumentieren]]"
---

# DV-11 · Dateivertrag Versandbeleg (`weg-manager.dispatch/v1`)

Ein Versandbeleg ist eine eigene Markdown-Notiz unter `<Wurzelordner>/Versandnachweise/`. Der Beirat legt sie im „Postausgang“ für einen bereits erfolgten tatsächlichen Versand an. „Postausgang“ und die Verläufe der betroffenen Vorgänge zeigen denselben Beleg.

## Beispiel

```yaml
---
schema: weg-manager.dispatch/v1
id: dispatch-2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6d
title: Hinweis zu Arbeiten
community_id: community-00000000-0000-4000-8000-000000000001
matter_ids:
  - matter-00000000-0000-4000-8000-000000000001
owner_information_id: owner-information-00000000-0000-4000-8000-000000000001
sent_on: 2026-11-29
channel: mail
recipient_label: Eigentümerverteiler
text_en: Work starts on Monday.
---
```

## Schlüssel

| Schlüssel | Typ | Regel |
| --- | --- | --- |
| `schema`, `id` | Text | Schema wie oben, stabile ID `dispatch-<uuid>`. |
| `title` | Text | Titel der versandten Vorlage zum Zeitpunkt der Erfassung. |
| `community_id` | Text | Genau eine Gemeinschaft. |
| `matter_ids` | Liste, optional | Betroffene Vorgänge derselben Gemeinschaft. |
| `message_bundle_id`, `owner_information_id` | Text | Genau eine Vorlage, ein [[DV-09 - Sammelentwurf v1]] oder eine [[DV-10 - Eigentümerinformation v1]]. |
| `sent_on` | Datum | Tatsächlicher Versandtag im lokalen Kalender. Der heutige Tag ist der Vorschlag. |
| `channel` | Text | `mail`, `letter`, `portal`, `phone` oder `other`. |
| `recipient_label` | Text | Bestätigte Empfängerbezeichnung oder benannter Eigentümerverteiler. |
| `recipient_id` | Text, optional | Kontakt-ID eines bestätigten Sammelentwurfs. Der Eigentümerverteiler steht als Bezeichnung im Beleg. |
| `text`, `text_de`, `text_en` | Text | Tatsächlich versandter Wortlaut. Für Sammelentwürfe wird `text` verwendet. Für Eigentümerinformationen werden die ausgewählten Sprachfassungen gespeichert. |
| `attachment_paths` | Liste, optional | Anlagenpfade aus der bestätigten Vorschau. |
| `removed_attachment_count` | Ganze Zahl, optional | Anzahl der durch kontrollierte Entfernung bereinigten Anlagenpfade, ohne Dateinamen. |
| `message_ref`, `note` | Text, optional | Freiwillige Nachrichtenreferenz und Bemerkung. |
| `resend_of_id` | Text, optional | Früherer Beleg derselben Vorlage für einen ausdrücklich neu erfassten tatsächlichen Versand. |

## Regeln zum Erfassen und Lesen

- Das Erfassen ist eine ausdrückliche Aktion. Der Beirat bestätigt Datum, Kanal, Empfänger und den tatsächlich versandten Inhalt. Eine Eigentümerinformation hält die ausdrücklich ausgewählte deutsche, englische oder beide Textfassungen fest.
- Der Beleg speichert eine Momentaufnahme. Spätere Änderungen am Entwurf verändern seinen Wortlaut und seine Empfängerbezeichnung nicht. Aus dem Beleg folgen weder Zustellung noch Antwort oder Erfüllung.
- Wiederholtes Speichern derselben Bestätigung verwendet dieselbe ID. Einen weiteren tatsächlichen Versand erfasst der Beirat mit der aktuellen geprüften Vorschau als neuen Beleg mit einem Verweis auf den früheren Versand.
- Eine Berichtigung wird als eigener verknüpfter [[DV-12 - Versandkorrektur v1|Korrekturvermerk]] erfasst. Der Originalbeleg bleibt als Historie bestehen.
- Bei [[PBI-27 - Unnötige private Inhalte entfernen]] ersetzt ein neutraler Hinweis den lokalen Anlagenpfad im Beleg. Versanddatum, Empfänger, Texte und Kennung bleiben erhalten. Bereits versandte Kopien sind gesondert zu prüfen.
- In „Woche“ kann der Beirat den Beleg je betroffenem Vorgang einem tatsächlich versandten Eskalationsschritt zuordnen. Die Zuordnung steht in [[DV-13 - Eskalationszuordnung v1]].

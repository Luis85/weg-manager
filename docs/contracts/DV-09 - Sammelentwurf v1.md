---
type: FileContract
id: DV-09
contract: weg-manager.message-bundle/v1
status: gültig
entities:
  - "[[docs/entities/ENT-10 - Nachrichtenentwurf]]"
  - "[[docs/entities/ENT-01 - Gemeinschaft]]"
  - "[[docs/entities/ENT-08 - Dokument]]"
requirements:
  - "[[PBI-18 - Nachrichten je Gemeinschaft bündeln]]"
---

# DV-09 · Dateivertrag Sammelentwurf (`weg-manager.message-bundle/v1`)

Beim Kopieren der Anlagenliste prüft der Postausgang die ausdrücklich gewählten Originale gegen den aktuellen Stand der Quellen und den geprüften Dateiinhalt nach [[DV-05 - Quelle v1]]. Die Vorschau zeigt gesperrte Anlagen mit Grund. Die Kopieraktion übernimmt die gewählte zulässige Teilmenge. Der verfasste Nachrichtentext hat seine eigene Vorschau und Kopieraktion.

Der Beirat prüft den Sammelentwurf im „Postausgang“. Er wählt dafür aktuelle Einzelentwürfe derselben Gemeinschaft für denselben Empfänger aus und benennt ihren gemeinsamen Anlass. Der gespeicherte Sammelentwurf ist eine eigene Markdown-Notiz unter `<Wurzelordner>/Nachrichtenbündel/`.

## Beispiel

```yaml
---
schema: weg-manager.message-bundle/v1
id: message-bundle-2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6d
title: Rückfragen zum Sachstand
community_id: community-00000000-0000-4000-8000-000000000001
recipient_id: contact-00000000-0000-4000-8000-000000000001
draft_ids:
  - message-draft-00000000-0000-4000-8000-000000000001
  - message-draft-00000000-0000-4000-8000-000000000002
matter_ids:
  - matter-00000000-0000-4000-8000-000000000001
language: de
board_role: Beirat
closing_de: Viele Grüße
closing_en: Kind regards
attachment_paths:
  - WEG Manager/Quellen/Angebot.png
---
Bitte prüfe das Angebot.

Bitte nenne den Termin.

Viele Grüße
Beirat
```

## Schlüssel

| Schlüssel | Obsidian-Typ | Regel |
| --- | --- | --- |
| `schema`, `id` | Text | Schema wie oben. Stabile ID `message-bundle-<uuid>`. |
| `title` | Text | Gemeinsamer Anlass und Grundlage des Dateinamens. |
| `community_id` | Text | Eine Gemeinschaft ([[DV-01 - Gemeinschaft v1]]). |
| `recipient_id` | Text | Genau ein für diese Gemeinschaft berechtigter Empfänger ([[DV-02 - Kontakt v1]]). |
| `draft_ids` | Liste | Ausgewählte Einzelentwürfe derselben Gemeinschaft und desselben Empfängers ([[DV-08 - Nachrichtenentwurf v1]]). |
| `matter_ids` | Liste | Vorgänge aus den ausgewählten Entwürfen. |
| `language` | Text | `de` oder `en`. Bestimmt die Grußformel. |
| `board_name`, `board_role`, `closing_de`, `closing_en` | Text, optional | Kopie des Beiratsprofils der Gemeinschaft zum Zeitpunkt der Vorschau. |
| `attachment_paths` | Liste, optional | Ausdrücklich ausgewählte Originale aus aktuellen Quellen der berücksichtigten Vorgänge. |
| `removed_attachment_count` | Ganze Zahl, optional | Anzahl der durch kontrollierte Entfernung bereinigten Anlagen. Der Postausgang zeigt einen neutralen Hinweis. |

## Lese- und Schreibregeln

- Der geprüfte Nachrichtentext steht im Notiztext. Text und Anlagendateinamen lassen sich getrennt kopieren. Die vollständigen Vault-Pfade sind in der Vorschau prüfbar.
- Die Grußformel stammt aus dem gespeicherten Beiratsprofil. Die Texte der Einzelentwürfe werden in diesem Schritt in ihrem Wortlaut übernommen. Eigentümerinformationen mit zwei Sprachfassungen haben den eigenen Dateivertrag [[DV-10 - Eigentümerinformation v1]].
- Die Vorschau zeigt den Empfänger und jede auswählbare Anlage. Eine Anlage bleibt bis zur ausdrücklichen Auswahl außen vor. Zuordnung und Verfügbarkeit werden beim Speichern geprüft.
- Beim Speichern wird der geprüfte Stand erneut kontrolliert. Hat sich ein Einzelentwurf, die Zuordnung, eine gewählte Anlage oder das Profil seit der Vorschau geändert, muss der Beirat die Vorschau aktualisieren.
- Beim Kopieren vergleicht der Postausgang die sichtbare Fassung mit der gespeicherten Notiz. Er prüft den Empfänger, die ausgewählten Anlagen und die Zuordnung zu aktuellen Einzelentwürfen. Bei einer Änderung ist eine neue Prüfung erforderlich.
- Die gespeicherten Angaben gehören zur Fassung des Sammelentwurfs. Spätere Änderungen am Profil gelten für neue Vorschauen.
- Die Aktion bereitet die manuelle Weitergabe vor. Die Versanddokumentation ist gesondert.
- Einen tatsächlichen Versand erfasst der Beirat ausdrücklich als eigenen [[DV-11 - Versandbeleg v1]]. Der Beleg speichert die tatsächlich versandte Fassung.

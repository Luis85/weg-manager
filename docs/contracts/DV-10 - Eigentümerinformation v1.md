---
type: FileContract
id: DV-10
contract: weg-manager.owner-information/v1
status: gültig
entities:
  - "[[docs/entities/ENT-10 - Nachrichtenentwurf]]"
  - "[[docs/entities/ENT-15 - Ausgabestand]]"
  - "[[docs/entities/ENT-01 - Gemeinschaft]]"
requirements:
  - "[[PBI-19 - Eigentümertexte zweisprachig prüfen]]"
---

# DV-10 · Dateivertrag Eigentümerinformation (`weg-manager.owner-information/v1`)

Die Eigentümerinformation ist eine gemeinsame Markdown-Notiz für zwei bearbeitbare Sprachfassungen. Sie gehört genau einer Gemeinschaft. Der Beirat bearbeitet und prüft sie im „Postausgang“. Neue Notizen liegen unter `<Wurzelordner>/Eigentümerinformationen/`.

## Beispiel

```yaml
---
schema: weg-manager.owner-information/v1
id: owner-information-2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6d
title: Hinweis zu Arbeiten
community_id: community-00000000-0000-4000-8000-000000000001
facts: Die Arbeiten sind beauftragt.
deadlines: Beginn am Montag.
actions: Der Zugang bleibt frei.
text_de: Die beauftragten Arbeiten beginnen am Montag. Bitte halte den Zugang frei.
text_en: The commissioned work begins on Monday. Please keep the entrance clear.
---
```

## Schlüssel

| Schlüssel | Obsidian-Typ | Regel |
| --- | --- | --- |
| `schema`, `id` | Text | Schema wie oben. Stabile ID `owner-information-<uuid>`. |
| `title` | Text | Pflicht. Anlass oder Titel der Eigentümerinformation, eine Zeile mit höchstens 300 Zeichen. |
| `community_id` | Text | Pflicht. Eine Gemeinschaft und ihr Eigentümerkreis ([[DV-01 - Gemeinschaft v1]]). |
| `facts`, `deadlines`, `actions` | Text | Gemeinsame Prüfgrundlage. Mindestens ein Abschnitt wird vor der Prüfung ausgefüllt. |
| `text_de`, `text_en` | Text | Bearbeitbare deutsche und englische Fassung, jeweils für die Prüfung erforderlich. |
| `matter_ids` | Liste, optional | Vorgänge derselben Gemeinschaft, die Originale als Anlagen beisteuern können. |
| `attachment_paths` | Liste, optional | Einzeln gewählte aktuelle Originale aus Quellen der berücksichtigten Vorgänge. |
| `removed_attachment_count` | Ganze Zahl, optional | Anzahl der durch kontrollierte Entfernung bereinigten Anlagen. Die geänderte Auswahl braucht eine erneute Prüfung beider Sprachfassungen. |
| `review_de`, `review_en` | Text, optional | Prüfbelege, die das Plugin je ausdrücklicher Prüfung für den aktuellen Stand schreibt. |

## Regeln zum Prüfen und Kopieren

- Der Beirat prüft, ob beide Texte denselben freigegebenen Sachstand, dieselben Fristen und dieselben geplanten Handlungen vermitteln. Die gemeinsame Grundlage dient dieser menschlichen Prüfung.
- Beide Prüfbelege gelten für dieselbe Fassung aus Titel, Gemeinschaft, beiden Texten, Prüfgrundlage und gewählten Anlagen. Der Stand enthält auch die Dateiinhalte der ausgewählten Originale.
- Gespeicherte Änderungen an einem Text, der Grundlage oder der Anlagenauswahl setzen beide Prüfungen zurück. Eine Änderung außerhalb des Plugins oder das Ersetzen einer Anlage am selben Pfad macht alte Prüfbelege ungültig.
- Der Postausgang vergleicht die sichtbare Fassung mit den aktuellen Daten und gibt das Kopieren erst nach zwei gültigen ausdrücklichen Prüfungen frei. Er kopiert den geprüften Text der gewählten Sprache. Die Empfängerliste wird bei der manuellen Kanalübergabe gepflegt.
- Einen tatsächlichen Versand erfasst der Beirat ausdrücklich als eigenen [[DV-11 - Versandbeleg v1]]. Der Beleg speichert die tatsächlich versandte Fassung.

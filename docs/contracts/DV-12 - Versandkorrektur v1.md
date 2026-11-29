---
type: FileContract
id: DV-12
contract: weg-manager.dispatch-correction/v1
status: gültig
entities:
  - "[[docs/entities/ENT-11 - Versanddokumentation]]"
requirements:
  - "[[PBI-20 - Tatsächlichen Versand dokumentieren]]"
---

# DV-12 · Dateivertrag Versandkorrektur (`weg-manager.dispatch-correction/v1`)

Ein Korrekturvermerk berichtigt die lokale Versanddokumentation. Der Beirat fügt ihn im „Postausgang“ dem betreffenden Versandbeleg hinzu. Der Vermerk steht als eigene Markdown-Notiz unter `<Wurzelordner>/Versandkorrekturen/` und wird am verknüpften Original angezeigt.

## Beispiel

```yaml
---
schema: weg-manager.dispatch-correction/v1
id: dispatch-correction-2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6d
title: Hinweis zu Arbeiten
community_id: community-00000000-0000-4000-8000-000000000001
dispatch_id: dispatch-00000000-0000-4000-8000-000000000001
corrected_on: 2026-11-29
remark: Die Nachricht wurde über das Portal übergeben.
---
```

| Schlüssel | Typ | Regel |
| --- | --- | --- |
| `schema`, `id` | Text | Schema wie oben, stabile ID `dispatch-correction-<uuid>`. |
| `title` | Text | Titel des zugehörigen Belegs. |
| `community_id` | Text | Dieselbe Gemeinschaft wie beim Versandbeleg. |
| `dispatch_id` | Text | Verknüpfter [[DV-11 - Versandbeleg v1]]. |
| `corrected_on` | Datum | Tag, an dem der Beirat den Vermerk erfasst. |
| `remark` | Text | Ausdrückliche Berichtigung des lokalen Belegs. |

Der Originalbeleg und sein gespeicherter Wortlaut bleiben erhalten. Eine Versandkorrektur dokumentiert nur die lokale Berichtigung. Sie ist weder ein neuer Versand noch ein Rückruf.

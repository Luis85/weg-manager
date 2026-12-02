---
type: FileContract
id: DV-20
contract: weg-manager.offer/v1
status: gültig
entities:
  - "[[docs/entities/ENT-18 - Angebot]]"
requirements:
  - "[[PBI-38 - Angebote fachlich vergleichen]]"
---

# DV-20 · Angebot v1

Eine Angebotsfassung ist eine UTF-8-Markdown-Notiz unter `<Wurzelordner>/Angebote/`. Sie belegt, welche Angaben der Beirat aus einer vorhandenen Quelle des Vorgangs erfasst hat. Das Original bleibt an der Quelle nach [[DV-05 - Quelle v1]].

| Property | Form | Bedeutung |
| --- | --- | --- |
| `schema` | Pflicht, Text | `weg-manager.offer/v1`. |
| `id` | Pflicht, Text | Dauerhafte Kennung `offer-<uuid>`. |
| `community_id` | Pflicht, Referenz | Gemeinschaft des Vorgangs. |
| `matter_id` | Pflicht, Referenz | Vorgang, in dem das Angebot verglichen wird. |
| `supplier_id` | Pflicht, Referenz | Kontakt mit der Rolle `third_party` in dieser Gemeinschaft. |
| `source_id` | Pflicht, Referenz | Vorhandene Quelle derselben Gemeinschaft, die dem Vorgang zugeordnet ist. |
| `version` | Pflicht, eine Zeile bis 120 Zeichen | Kennzeichnung der Angebotsfassung. |
| `scope_version` | Optional, eine Zeile bis 120 Zeichen | Kennzeichnung des Leistungsstands. |
| `amount_eur` | Optional, Zahl | Belegter Betrag in EUR mit bis zu zwei Nachkommastellen. Null ist ein bekannter Betrag. |
| `price_basis` | Optional, Text | `net`, `gross` oder `unknown`. Leer wird wie `unknown` angezeigt. |
| `execution_on` | Optional, Datum | Angebotenes Ausführungsdatum als `YYYY-MM-DD`. |
| `valid_until` | Optional, Datum | Letzter Tag der Angebotsbindung als `YYYY-MM-DD`. |
| `exclusions` | Optional, Text bis 3000 Zeichen | Dokumentierte Ausschlüsse. Ein leerer Eintrag lässt die Ausschlüsse unbekannt. |
| `supersedes_id` | Optional, Referenz | Vorgängerfassung desselben Anbieters in demselben Vorgang. |

```yaml
---
schema: weg-manager.offer/v1
id: offer-00000000-0000-4000-8000-000000000001
community_id: community-00000000-0000-4000-8000-000000000001
matter_id: matter-00000000-0000-4000-8000-000000000001
supplier_id: contact-00000000-0000-4000-8000-000000000001
source_id: source-00000000-0000-4000-8000-000000000001
version: Erstangebot
scope_version: Leistungsstand A
amount_eur: 1250.5
price_basis: gross
execution_on: 2027-01-20
exclusions: Malerarbeiten
---
```

Eine Überarbeitung wird als eigenständige Fassung gespeichert. Der Vorgänger und die Originale an den Quellen bleiben erhalten. Der Vergleich zeigt verschiedene Leistungsstände und lässt fehlende Werte offen. Beträge bleiben in ihrer erfassten Preisbasis. Eine begründete Präferenz steht im Vorgang nach [[DV-03 - Vorgang v1]] und verweist auf genau eine Fassung.

Beim Speichern gleicht das Plugin den ausgewählten Beleg mit der im Formular angezeigten Grundlage ab. Ändert sich nach der Auswahl der Angebotsinhalt oder der Beleg, bleibt der Präferenzverweis erhalten und der Vergleich weist auf die erneute Prüfung hin.

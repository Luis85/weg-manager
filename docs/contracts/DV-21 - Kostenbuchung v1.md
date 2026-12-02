---
type: FileContract
id: DV-21
contract: weg-manager.cost-posting/v1
status: gültig
entities:
  - "[[docs/entities/ENT-36 - Kostenbuchung]]"
requirements:
  - "[[PBI-39 - Dokumentierten Rechnungsrest nachvollziehen]]"
---

# DV-21 · Kostenbuchung v1

Eine Markdown-Notiz in `<Wurzelordner>/Kostenbuchungen/` dokumentiert eine Rechnungsfassung.

| Property | Form | Bedeutung |
| --- | --- | --- |
| `schema`, `id` | Pflicht, Text | `weg-manager.cost-posting/v1` und dauerhafte Kennung `cost-posting-<uuid>`. |
| `paying_community_id`, `matter_id` | Pflicht, Referenzen | Zahlende Gemeinschaft und zugehöriger Vorgang. |
| `supplier_id`, `source_id` | Pflicht, Referenzen | Lieferant mit Rolle „Dritte“ in dieser Gemeinschaft und Rechnungsbeleg des Vorgangs. |
| `source_basis` | Prüfsumme | Bindet die erfassten Angaben an den geprüften Rechnungsbeleg. Bei verändertem Beleg bleibt der Rest bis zur Korrektur offen. |
| `invoice_number`, `version` | Pflicht, Text | Rechnungsnummer des Lieferanten und Bezeichnung der Fassung. |
| `invoice_kind` | Pflicht, Code | `single`, `instalment` oder `final`. |
| `posted_on`, `due_on` | Datum | Rechnungsdatum, optional zusätzlich die Fälligkeit. |
| `amount_cents` | Pflicht, ganze EUR-Cent | Dokumentgesamtbetrag. |
| `credited_cents`, `payable_cents` | Optional, ganze EUR-Cent | Im Dokument bereits berücksichtigter Betrag und ausdrücklich belegter Zahlbetrag. |
| `review_note` | Optional, Text | Prüfvermerk zu dieser Fassung. |
| `supersedes_id` | Optional, Referenz | Unmittelbar vorausgehende Fassung derselben Rechnung. |

```yaml
---
schema: weg-manager.cost-posting/v1
id: cost-posting-00000000-0000-4000-8000-000000000001
paying_community_id: community-00000000-0000-4000-8000-000000000001
matter_id: matter-00000000-0000-4000-8000-000000000001
supplier_id: contact-00000000-0000-4000-8000-000000000001
source_id: source-00000000-0000-4000-8000-000000000001
source_basis: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
invoice_number: R-17
version: Erstfassung
invoice_kind: final
posted_on: 2026-12-03
amount_cents: 50000
credited_cents: 10000
payable_cents: 40000
---
```

Das Plugin erzeugt die Prüfsumme beim Erfassen aus der vorhandenen Quelle. Die Prüfsumme im Beispiel steht stellvertretend für diese konkrete Quelle. Fehlt die Prüfsumme oder ändert sich der Beleg, bleibt der Rest bis zur erneuten Dokumentation offen.

Der Rest wird aus dem Zahlbetrag und den für diese Grundlage geprüften Bewegungen nach [[DV-22 - Kontobewegung v1]] berechnet. Bei weiteren 150 EUR eindeutig zusätzlicher, als erfolgt gemeldeter Zahlung ergibt das Beispiel 250 EUR Rest. Eine Überzahlung bleibt sichtbar. Eine Korrektur erhält eine eigene Notiz. Frühere Beurteilungen bleiben an ihrer Fassung. Ohne eindeutige Grundlage oder bei offener Zuordnung erscheint „zu klären“.

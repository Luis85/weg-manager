---
type: FileContract
id: DV-22
contract: weg-manager.bank-transaction/v1
status: gültig
entities:
  - "[[docs/entities/ENT-37 - Kontobewegung]]"
requirements:
  - "[[PBI-39 - Dokumentierten Rechnungsrest nachvollziehen]]"
---

# DV-22 · Kontobewegung v1

Eine manuell erfasste Bewegung liegt als Markdown-Notiz unter `<Wurzelordner>/Kontobewegungen/`.

| Property | Form | Bedeutung |
| --- | --- | --- |
| `schema`, `id` | Pflicht, Text | `weg-manager.bank-transaction/v1` und stabile Kennung `bank-transaction-<uuid>`. |
| `community_id` | Pflicht, Referenz | Gemeinschaft der Bewegung. |
| `cost_posting_ids` | Pflicht, Liste | Betroffene Kostenbuchungen dieser Gemeinschaft. Mehrere betroffene Rechnungen kennzeichnen einen gemeinsamen Klärungsfall. |
| `amount_cents` | Pflicht, ganze EUR-Cent | Vorzeichenbehafteter Betrag. Ein Abgang ist negativ. |
| `payment_status` | Pflicht, Code | `prepared`, `reported_initiated`, `reported_paid` oder `cancelled`. |
| `value_date` | Datum | Erforderlich für eine als erfolgt gemeldete Zahlung. |
| `receipt_state` | Pflicht, Code | `missing` oder `available`, unabhängig vom Zahlungsstatus. |
| `source_id`, `payment_ref` | Optional | Zugeordnete Belegquelle und manuelle Zahlungsreferenz. |
| `assignments` | Optional, Liste | Einzelprüfungen. Jeder Text enthält Kostenbuchungs-ID, Prüfsumme der geprüften Rechnungs- und Bewegungsdaten und Zuordnung, getrennt durch senkrechte Striche. Zulässig sind `additional`, `included` und `unclear`. Die zuletzt dokumentierte Prüfung für die Fassung ist maßgeblich. |
| `corrects_id` | Optional, Referenz | Vorgänger der lokalen Korrektur oder Stornierung. Frühere Einträge bleiben lesbar. |

```yaml
---
schema: weg-manager.bank-transaction/v1
id: bank-transaction-00000000-0000-4000-8000-000000000001
community_id: community-00000000-0000-4000-8000-000000000001
cost_posting_ids:
  - cost-posting-00000000-0000-4000-8000-000000000001
amount_cents: -15000
payment_status: reported_paid
value_date: 2026-12-03
receipt_state: missing
payment_ref: Referenz 17
---
```

Dieses Beispiel hat noch keine geprüfte Zuordnung. Erst mit einer aktuellen Einzelprüfung als „zusätzlich“ kann der Abgang den dokumentierten Rest mindern. Bereits angerechnete, vorbereitete, veranlasste oder stornierte Zahlungen werden nicht abgezogen. Nach einem Fassungswechsel werden bisherige Zuordnungen einzeln erneut geprüft. Bei einer Sammelzahlung verweist dieselbe Bewegung auf die betroffenen Rechnungen. Ihre Reste bleiben bis zur Klärung offen.

Die Prüfsumme einer Zuordnung bindet Rechnungsgrundlage, Zahlungsbetrag, Status, Datum, Referenz, Rechnungsbezüge und die verknüpfte Belegquelle. Ist belegt, dass der gesamte Betrag einer einzigen Rechnung gehört, kann eine Korrektur diesen Bezug dokumentieren. Eine geänderte Zahlungsgrundlage oder ein geänderter Klärungsbeleg erfordert erneute Prüfung.

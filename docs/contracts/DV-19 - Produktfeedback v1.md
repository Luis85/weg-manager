---
type: FileContract
id: DV-19
contract: weg-manager.product-feedback/v1
status: gültig
entities:
  - "[[docs/entities/ENT-17 - Produktfeedback]]"
requirements:
  - "[[PBI-37 - Konkretes Produktfeedback nachverfolgen]]"
---

# DV-19 · Produktfeedback v1

Eine eigenständige UTF-8-Markdown-Notiz unter `<Wurzelordner>/Produktfeedback/` hält eine lokale Beobachtung und ihre späteren Beurteilungen fest. Die Notiz gehört zur Produktnutzung im Vault. Sie hat keine Gemeinschaftszuordnung.

| Property | Form | Bedeutung |
| --- | --- | --- |
| `schema` | Pflicht, Text | `weg-manager.product-feedback/v1`. |
| `id` | Pflicht, Text | Dauerhafte Kennung `product-feedback-<uuid>`. |
| `flow` | Pflicht, eine Zeile, bis 160 Zeichen | Betroffener Ablauf. Grundlage für den Dateinamen beim Anlegen. |
| `observation` | Pflicht, Text bis 4000 Zeichen | Konkrete Beobachtung. |
| `expectation` | Pflicht, Text bis 4000 Zeichen | Erwartetes Verhalten. |
| `impact` | Pflicht, Text bis 4000 Zeichen | Auswirkung auf die eigene Arbeit. |
| `version` | Optional, eine Zeile, bis 80 Zeichen | Produktversion bei der ursprünglichen Beobachtung. |
| `external_ref` | Optional, HTTP(S)-URL ohne Zugangsdaten bis 2000 Zeichen | Link zu einer manuell eingereichten Meldung. |
| `reassessments` | Optional, YAML-Liste aus Texten | Jede erneute Beurteilung enthält in der ersten Zeile die Version und danach den Beurteilungstext. Die Liste folgt der Erfassungsreihenfolge. |

Die Version einer erneuten Beurteilung ist einzeilig und bis 80 Zeichen lang. Der folgende Beurteilungstext kann mehrere Zeilen umfassen und ist bis 4000 Zeichen lang. Eine neue Beurteilung wird an diese Liste angehängt. Die ursprüngliche Beobachtung bleibt als Bezug erhalten.

```yaml
---
schema: weg-manager.product-feedback/v1
id: product-feedback-00000000-0000-4000-8000-000000000001
flow: Wochenarbeit
observation: Die Herkunft einer Angabe war schwer zu finden.
expectation: Die Quelle steht direkt beim Sachstand.
impact: Ich musste die Akte zusätzlich öffnen.
version: 0.4.0
reassessments:
  - |-
    0.5.0
    Die Quelle ist jetzt mit einem Schritt erreichbar.
---
```

Die bereinigte Fassung für die Weitergabe wird getrennt und zunächst leer in der Vorschau verfasst. Der ausdrücklichen Prüfung folgt eine manuelle Kopieraktion. Der Entwurf und seine Freigabe sind Sitzungszustand und gehören nicht zum Dateivertrag. Externes Senden bleibt ein eigener manueller Schritt.

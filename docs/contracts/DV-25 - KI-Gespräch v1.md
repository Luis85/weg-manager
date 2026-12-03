---
type: FileContract
id: DV-25
contract: weg-manager.conversation/v1
status: gültig
entities:
  - "[[docs/entities/ENT-22 - AI-Gespräch]]"
requirements:
  - "[[PBI-47 - AI-Chat über die eigene Claude-Subscription nutzen]]"
---

# DV-25 · KI-Gespräch v1

Bei ausdrücklichem Speichern legt der Chat eine Markdown-Notiz in `<Wurzelordner>/KI-Gespräche/` an. Sie hält die im Chat sichtbaren Aufträge und Antworten einschließlich erkennbarer Teilantworten fest.

| Schlüssel | Bedeutung |
| --- | --- |
| `schema`, `id` | `weg-manager.conversation/v1` und stabile Kennung `conversation-<uuid>`. |
| `community_id` | Gemeinschaft des Gesprächs. |
| `created_at` | Zeitpunkt der ausdrücklich gespeicherten Fassung in UTC. |
| `matter_ids`, `source_ids` | Optionale Listen der im Gespräch ausgewählten Vorgang- und Quellenkennungen. |

Der Notiztext enthält pro Runde den Zeitpunkt, den sichtbaren Ausgang, die referenzierten Notizkennungen sowie die wörtliche Frage und Antwort. Frage und Antwort stehen in eingerückten Markdown-Blöcken. So behalten enthaltene Markdown-Zeichen ihre wörtliche Bedeutung. Die Datei enthält weder Anmeldedaten noch eine Kopie der Kontextauszüge. Aus einer Antwort entstehen Vorschläge, die der Beirat in den vorhandenen Fachansichten bearbeiten kann.

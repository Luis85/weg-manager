---
type: FileContract
id: DV-16
contract: weg-manager.output/v1
status: gültig
entities:
  - "[[docs/entities/ENT-15 - Ausgabestand]]"
  - "[[docs/entities/ENT-01 - Gemeinschaft]]"
  - "[[docs/entities/ENT-04 - Vorgang]]"
requirements:
  - "[[PBI-28 - Empfängerbezogene Ausgabe prüfen]]"
---

# DV-16 · Dateivertrag Ausgabestand (`weg-manager.output/v1`)

Eine bestätigte empfängerbezogene Ausgabe erhält eine Markdown-Notiz unter `<Wurzelordner>/Ausgabestände/`. Der Text entspricht bytegenau dem geprüften Vorschautext. Die einzeln ausgewählten Anlagen stehen als Pfade in den Eigenschaften der Notiz und sind in der Vorschau separat sichtbar.

Quartalsüberblicke und interne Versammlungsvorlagen folgen dem Ausgabevertrag [[DV-18 - Berichte und Versammlungsvorlagen v1]].

| Schlüssel | Typ | Regel |
| --- | --- | --- |
| `schema`, `id` | Text | Schema wie oben, stabile ID `output-<uuid>`. |
| `title` | Text | Titel der Notiz. |
| `community_id` | Referenz | Eine Gemeinschaft nach [[DV-01 - Gemeinschaft v1]]. |
| `audience` | Text | `manager` für Verwaltung, `owners` für Eigentümerkreis oder `deputy` für Vertretung. |
| `recipient_id` | Referenz, optional | Aktiver Kontakt mit der passenden Rolle in dieser Gemeinschaft nach [[DV-02 - Kontakt v1]]. Der Eigentümerkreis verwendet eine gemeinsame Bezeichnung. |
| `recipient_label` | Text | Geprüfte Bezeichnung des Empfängers. |
| `as_of` | Datum | Standdatum der Vorschau. |
| `anchor_matter_id` | Referenz | Ausgangsvorgang nach [[DV-03 - Vorgang v1]]. |
| `matter_ids` | Liste | Ausgewählte Vorgänge derselben Gemeinschaft, einschließlich Ausgangsvorgang. |
| `section_ids` | Liste, optional | Einzelne ausgewählte Textabschnitte in Ausgabereihenfolge. |
| `attachment_paths` | Liste, optional | Einzeln ausgewählte, aktuell geprüfte Originale in Ausgabereihenfolge. |
| `basis_hash` | Text | SHA-256 der geprüften Auswahl, der Fassung und ihres Empfängerkontexts. |
| `reviewed_at` | Text | Bestätigungszeitpunkt in UTC. |
| `removed_attachment_count` | Ganze Zahl, optional | Neutraler Vermerk bei späterer kontrollierter Entfernung nach [[PBI-27 - Unnötige private Inhalte entfernen]]. |
| Notiztext | Text | Unveränderter Vorschautext in einem literalen Markdown-Codeblock ohne Sprachkennung. Die Begrenzung ist länger als jede Backtick-Folge der geprüften Inhalte. |

## Prüfung, Speicherung und Kopie

- Ausgangspunkt ist die Vorgangsakte. Der Beirat wählt Empfänger, Vorgänge, Abschnitte und jede gewünschte Anlage. Zum Speichern braucht es mindestens einen Abschnitt oder eine Anlage und eine ausdrückliche Bestätigung der Vorschau.
- Die Auswahl einer Vertretung mit passender Rolle erlaubt aktuell eingestufte, einzeln gewählte interne Bewertungsabschnitte. Aktuell weitergabegeprüfte Sachinformationen und Originale sind für alle angebotenen Kontexte auswählbar. Private Inhalte sind gesperrt.
- Vor dem Speichern und Kopieren prüft das Plugin die konkrete Fassung, die aktuelle Auswahl und die Zugehörigkeit erneut. Eine Änderung am gespeicherten Stand oder an seiner Prüfgrundlage erfordert eine neue Vorschau. Die Kopieraktion übernimmt genau den Text der gespeicherten und bestätigten Vorschau.
- Bei der kontrollierten Entfernung prüft das Plugin die strukturierte Anlagenliste als lokalen Verweis. Linksyntax innerhalb des erzeugten Codeblocks bleibt wörtlicher Text.
- Die lokale Notiz dokumentiert die geprüfte Fassung. Der tatsächliche Versand hat seine eigene Dokumentation. Das Übergabepaket gehört zu [[PBI-29 - Sachstand lesbar übergeben]].

## Lesbares Übergabepaket

Aus einem noch gültigen Ausgabestand lässt sich ausdrücklich ein ZIP im Ordner `<Wurzelordner>/Ausgabepakete/` erzeugen. Ältere Ausgabestände können aus der Vorgangsakte erneut ausgewählt werden. Die erneute Prüfung verwendet ihr ursprüngliches `as_of` und kontrolliert die aktuelle Zuordnung, sämtliche ausgewählten Inhalte und die exakten Bytes der Anlagen.

- `Sachstand.md` enthält den unveränderten geprüften Text. Gewählte nächste Schritte und Quellenabschnitte stehen in diesem Text.
- `Anlagen.md` nennt den Empfängerkontext und listet die Dateien im Paket als wörtlichen Text.
- `Anlagen/` enthält je bewusst ausgewähltem Original dieselben Dateibytes unter einem nummerierten, portablen Dateinamen.

Ein fehlendes oder geändertes Original sperrt die Paketaktion und wird als Prüfproblem angezeigt. Für eine geänderte Auswahl braucht es eine neue bestätigte Vorschau. Die erzeugte Kopie wird separat weitergegeben und aufbewahrt. Eine vollständige Sicherung und der tatsächliche Versand sind eigene Abläufe.

---
type: FileContract
id: DV-17
contract: weg-manager.backup/v1
status: gültig
requirements:
  - "[[PBI-30 - Bestand sichern und wiederherstellen]]"
---

# DV-17 · Dateivertrag Arbeitsbereichssicherung (`weg-manager.backup/v1`)

Eine ausdrücklich gespeicherte Sicherung ist ein ZIP im Ordner `<Wurzelordner>/Sicherungen`. Enthalten sind die sichtbaren Dateien des Arbeitsordners und ausgelagerte WEG-Manager-Notizen, deren aktuelle Markdown-Datei eine lesbare WEG-Manager-Schemaangabe enthält. Verknüpfte Originale werden auch außerhalb des Arbeitsordners aufgenommen, soweit die Links in `files` oder `attachment_paths` aufgelöst werden können. Der Obsidian-Konfigurationsordner, der Papierkorb, versteckte Dateien und ZIP-Dateien in den vorgesehenen Ordnern `Ausgabepakete` und `Sicherungen` sind von der Auswahl ausgenommen.

## Archivstruktur

| Pfad | Inhalt |
| --- | --- |
| `backup-manifest.json` | UTF-8-kodiertes Manifest mit Schema, Umfang und Prüfsummen. |
| `files/<Nummer>.md` oder `files/<Nummer>.bin` | Nummerierte Originalbytes der im Manifest zugeordneten Datei. Markdown bewahrt Frontmatter, Notiztext und Zeilenenden. |

## Manifest

| Schlüssel | Bedeutung |
| --- | --- |
| `schema` | `weg-manager.backup/v1`. |
| `root_folder` | Arbeitsordner zum Zeitpunkt der Sicherung. |
| `created_on` | Lokaler Kalendertag der Sicherung im Format `YYYY-MM-DD`. |
| `files` | Pro Datei ein Objekt mit `path` (relativer Vault-Pfad), `entry` (Archivpfad der nummerierten Datei), `size` (Bytezahl) und `sha256` (SHA-256 als 64 Hex-Zeichen). |
| `missing_references` | Pro fehlendem Original ein Objekt mit `from` (Pfad der Notiz) und `target` (Linkziel ohne Anzeigealias). Eine leere Liste bezeichnet eine Sicherung ohne festgestellte Lücken in diesen Anlagenfeldern. |

Die Vorschau zeigt Umfang und fehlende Originale. Weicht die Auswahl beim Speichern von der Vorschau ab oder ändert sich eine für die Auswahl maßgebliche Notiz beim Lesen, muss die Vorschau erneut geprüft werden. Die nummerierten Archivnamen trennen die Originalpfade von den Namen beim Entpacken.

Markdown-Dateien sind mit gängigen Archiv- und Markdown-Werkzeugen lesbar. Das Manifest ordnet die Originalpfade zu.

Die ZIP-Einträge sind unkomprimiert. Die Originalpfade müssen sichtbar, relativ zum Vault und ohne plattformabhängige Namenskollisionen sein.

## Wiederherstellung

Im Ziel-Vault ist derselbe Arbeitsordner eingestellt. Das ZIP wird von außerhalb des Ziel-Vaults ausgewählt. Die Vorschau prüft die Archivstruktur, jeden Originalpfad sowie Bytezahl und SHA-256 aller Dateien. Sie zeigt das Sicherungsdatum, den Umfang und fehlende Originalverweise. Geschrieben wird erst nach Bestätigung.

Alle Dateien werden mit ihren ursprünglichen Vault-Pfaden und Bytes angelegt, auch ausgelagerte Notizen und Originale. Vorhandene Dateien bleiben erhalten. Ein sichtbarer Bestand ist nur zulässig, wenn jede Datei dem exakten Pfad und Inhalt einer Datei derselben Sicherung entspricht. So kann eine unterbrochene Wiederherstellung nach einer neuen Vorschau fortgesetzt werden. Konfiguration und Papierkorb bleiben außen vor.

# WEG Manager · Dateiverträge

Die Fachnotizen und Originale liegen als gewöhnliche Dateien im Vault. Du kannst sie mit einem Texteditor lesen und vertragskonform bearbeiten. Das ZIP enthält die Dokumentation. Deine Arbeitsdaten bleiben in ihren Vault-Ordnern.

## Einen Vorgang lesen

1. Öffne die Markdown-Datei im Arbeitsordner `Vorgänge/`. Der YAML-Block zwischen den beiden `---` am Anfang enthält den Datensatz. `schema` nennt Typ und Version, `id` die stabile Kennung.
2. Lies `outcome`, `status` und `next_step`. Suche für `community_id` und `responsible_id` die Notiz mit der entsprechenden `id`. Dateinamen können sich ändern.
3. Ein To-do verweist über `matter_id` auf den Vorgang. Eine Quelle nennt ihn in `matter_ids`. Beide gehören zur selben Gemeinschaft. Die Quelle hält Originale in `files` als Wikilinks. Einen kurzen Link wie `[[Angebot.pdf]]` kannst du über den Dateinamen suchen. Bei mehreren Treffern prüfst du den passenden Pfad.

Beginne mit [Gemeinschaft](contracts/DV-01%20-%20Gemeinschaft%20v1.md), [Kontakt](contracts/DV-02%20-%20Kontakt%20v1.md), [Vorgang](contracts/DV-03%20-%20Vorgang%20v1.md), [To-do](contracts/DV-04%20-%20To-do%20v1.md) und [Quelle](contracts/DV-05%20-%20Quelle%20v1.md). Im Ordner `contracts/` liegen auch die Verträge der weiteren Notiztypen und der Arbeitsbereichssicherung.

## Eine Änderung vorbereiten

- Lies zuerst den Vertrag für das konkrete `schema`. Bei einem Vorgang kannst du z. B. `next_step` zu „Termin für die Besichtigung erfragen“ ändern. Bewahre `id`, vorhandene unbekannte Properties, Kommentare und den übrigen Markdown-Text. Für einen neuen Datensatz gilt das ID-Muster aus seinem Vertrag. Verweise müssen auf vorhandene IDs des richtigen Typs und der richtigen Gemeinschaft zeigen.
- Halte Originaldateien bytegenau fest. Passe nur den vorgesehenen Verweis an, wenn du ein anderes Original zuordnen willst. Kläre fehlende oder mehrdeutige Verweise anhand der vorhandenen Dateien.
- Liegt ein Entwurf vor, behandle ihn als Entwurf. Versandbelege, menschliche Bestätigungen, Beschlussnachweise und Aufbewahrungsentscheidungen brauchen die zugrunde liegende Handlung und den vorgesehenen Prüfablauf. Nach Änderungen an einer geprüften Fassung prüfst du den aktuellen Stand erneut.
- Kläre vor dem Speichern konkurrierende Änderungen. Das Plugin zeigt Konflikte im offenen Formular und Auffälligkeiten im Vault an. Verwende bei einer unbekannten neueren Version den passenden Vertrag.

Bei Arbeit mit einem Agenten legst du den zugänglichen Ordner und die erlaubten Änderungen außerhalb des Plugins fest. Die Dateiverträge beschreiben die Daten und zulässige Schreibvorgänge. Die tatsächlichen Dateiberechtigungen bestimmt deine Umgebung.

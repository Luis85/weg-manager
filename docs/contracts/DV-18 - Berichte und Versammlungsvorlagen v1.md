---
type: FileContract
id: DV-18
contract: weg-manager.reporting-markdown/v1
status: gültig
entities:
  - "[[docs/entities/ENT-15 - Ausgabestand]]"
  - "[[docs/entities/ENT-09 - Entscheidungskarte]]"
requirements:
  - "[[PBI-34 - Quartalsüberblick zusammenstellen]]"
  - "[[PBI-35 - Versammlungsvorlage vorbereiten]]"
---

# DV-18 · Berichte und Versammlungsvorlagen

Die beiden Ausgaben sind UTF-8-Markdown-Dateien unter `<Wurzelordner>/Berichte/`. Die Notation im Feld `contract` versioniert diesen Dateivertrag. Die Dateien bestehen aus dem geprüften Markdown-Text. Beim Speichern bleiben vorhandene Dateien erhalten. Eine gespeicherte Ausgabe dokumentiert den geprüften lokalen Stand zum Zeitpunkt der Speicherung.

## Quartalsüberblick

- Er nennt die Gemeinschaft und das Kalenderquartal. Der Zeitraum gilt für das Geschehensdatum des ausgewählten Verlaufsereignisses. Ein bewusst einbezogenes früheres Ereignis trägt die Kennzeichnung „Übertrag“.
- Ein gewähltes Ereignis liefert eine ausdrücklich geprüfte Sachinformation aus seiner zugeordneten Quelle. Die deutschen und englischen Texte basieren auf derselben Auswahl und werden jeweils für die gemeinsame Vorschau bestätigt. Speichern prüft diese Auswahl und ihre Quellen erneut.
- Der Empfängerkontext ist der Eigentümerkreis der Gemeinschaft. Die Ausgabe enthält die geprüften Texte und ihre zeitliche Einordnung. Interne Bewertungen, Eskalationsstufen, interne Notizen und Originaldateien bleiben in der Arbeitsgrundlage.

## Versammlungsvorlage

- Sie nennt die Gemeinschaft und ist als interner Arbeitsentwurf für den Beirat gekennzeichnet. Ein kurzer Einstieg nennt die gewählten Tagesordnungspunkte.
- Pro gewählter Entscheidungskarte sind Anlass, Optionen und Folgen, Empfehlung und zugehörige Quellen erkennbar. Ein möglicher Beschlusswortlaut steht gesondert als Beschlussentwurf. Ein belegter gefasster Beschluss bleibt ein eigener Sachverhalt.
- Speichern prüft die für die Vorschau gewählten Karten und Quellen erneut. Die Entscheidungskarten bleiben in der Vorgangsakte.

---
type: FileContract
id: DV-23
contract: weg-manager.calendar-snapshot/v1
status: gültig
entities:
  - "[[docs/entities/ENT-05 - Termin]]"
requirements:
  - "[[PBI-40 - Ausgewählten Termin in Kalender übernehmen]]"
---

# DV-23 · Kalendermomentaufnahme v1

Eine `.ics`-Datei in `<Wurzelordner>/Kalender/` lässt sich manuell in einen Kalender importieren. Sie enthält genau einen Ganztagstermin nach [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545).

| ICS-Angabe | Bedeutung |
| --- | --- |
| `UID` | Undurchsichtige Kennung des Datensatzes und des gewählten Datumsfelds. Sie bleibt bei Datum und Titeländerungen stabil. |
| `DTSTART;VALUE=DATE` | Genau der gewählte Kalendertag in der Form `YYYYMMDD`. |
| `DTSTAMP` | Erstellungszeitpunkt der Datei in UTC. |
| `SUMMARY` | Terminart und neutrale Vorgangsnummer oder To-do-Kennung. Ein ausdrücklich eingegebener Titelzusatz wird nach Prüfung ergänzt. |

Die Datei verwendet UTF-8 und CRLF. Beim Schreiben wird der geprüfte Terminstand erneut abgeglichen. Der Dateiname leitet sich aus der Kalenderkennung und dem Kalendertag ab. Wird unter den gespeicherten Dateien für diese Kennung ein anderer Tag gefunden, weist das Plugin auf den manuellen Abgleich im Zielkalender hin. Der Zielkalender entscheidet über den Import wiederholter Kennungen.

Der Export trägt keine internen Notizen, Anlagen, Originaltitel, Vault-Pfade oder Bearbeiterdaten. Die Terminangaben im Vault bleiben maßgeblich. Eine Momentaufnahme wird als Datei abgelegt und besitzt keinen eigenen Notizdatensatz.

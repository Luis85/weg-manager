---
type: FileContract
id: DV-24
contract: weg-manager.google-attempt/v1
status: gültig
requirements:
  - "[[PBI-43 - Google-Konto für ausgewählte Dienste verbinden]]"
  - "[[PBI-44 - Geprüfte E-Mails über Gmail versenden]]"
  - "[[PBI-45 - Ausgewählte Dokumente über Google Drive freigeben]]"
---

# DV-24 · Google-Übertragungsversuch v1

Ein Übertragungsversuch ist eine Markdown-Notiz in `<Wurzelordner>/Google-Übertragungen/`. Vor der ersten Dienstanfrage wird der geprüfte Stand mit Status `pending` gespeichert. Nach einem Abbruch steht ein solcher Versuch in der Oberfläche für einen unklaren Ausgang. Das Plugin wiederholt ihn nicht selbstständig.

| Schlüssel | Bedeutung |
|---|---|
| `schema`, `id` | `weg-manager.google-attempt/v1` und stabile Kennung des Versuchs. |
| `service`, `status` | `gmail` oder `drive`. Status `pending`, `confirmed`, `failed`, `unknown`, `partial`, `manually-sent` oder `manually-not-sent`. |
| `community_id`, `source_id`, `title` | Gemeinschaft, ursprüngliche geprüfte Notiz und geprüfter Betreff oder Titel. |
| `account`, `account_subject` | Sichtbare Adresse und stabile Google-Kontokennung. |
| `recipients`, `attempted_at`, `message_id`, `reference` | Hauptempfänger, UTC-Zeitpunkt, bei Gmail die Suchkennung und optional die bestätigte Gmail-Referenz. |

Der Notiztext enthält einen JSON-Datensatz mit geprüfter Fassung, CC/BCC, Namen und Prüfsummen der Dateien sowie den später bekannten Datei- und Berechtigungsergebnissen. Es werden keine Dateibytes in der Notiz kopiert. Drive legt zuerst einen leeren, vom Plugin erstellten Ordner in der persönlichen Ablage an. Die Notiz dokumentiert die Zielreferenz, Dateiübertragungen und die namentlichen Leserechte. Ein Drive-Link wird erst nach Prüfung des Empfängerkreises zum Kopieren angeboten.

Die Google-Verbindung verwendet eine im Systembrowser bestätigte [Desktop-Autorisierung mit PKCE](https://developers.google.com/identity/protocols/oauth2/native-app). Der Zugriffstoken bleibt bis zum Trennen, Ablauf oder Plugin-Neustart im Arbeitsspeicher. Die OAuth-Clientkonfiguration liegt in den Obsidian-Secrets `weg-manager-google-client-id` und `weg-manager-google-client-secret`. Der Desktop-Pilot benötigt einen für Testkonten konfigurierten Google-OAuth-Client und die ausgewählten aktivierten APIs. Diese Werte gehören weder in Fachnotizen noch in Diagnoseausgaben.

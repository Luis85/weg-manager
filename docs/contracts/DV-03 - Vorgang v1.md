---
type: FileContract
id: DV-03
contract: weg-manager.matter/v1
status: gültig
entities:
  - "[[docs/entities/ENT-04 - Vorgang]]"
requirements:
  - "[[PBI-05 - Einen Vorgang erfassen und wiederfinden]]"
---

# DV-03 · Dateivertrag Vorgang (`weg-manager.matter/v1`)

Ein Vorgang (eine Zusage, eine Frist, eine Frage oder eine Aufgabe mit genau einem überprüfbaren Ergebnis) ist genau eine Markdown-Notiz mit YAML-Frontmatter. Die Notiz ist der einzige Speicher des Vorgangs ([[K-14 - Markdown und Frontmatter als offene Datengrundlage]], [[DF-22 - Notizen als maßgeblicher Datenbestand]]). Menschen und Agenten dürfen sie ohne Plugin anlegen und ändern, wenn sie diesen Vertrag einhalten. Schlüssel und Werte-Codes sind englisch (ADR 0006, ADR 0007). Entschieden vom Produktverantwortlichen am 26.11.2026 ([[PBI-05 - Einen Vorgang erfassen und wiederfinden]], Kommentare).

## Beispiel

```yaml
---
schema: weg-manager.matter/v1
id: matter-5d6e7f80-9a1b-4c2d-8e3f-4a5b6c7d8e9f
number: 41
community_id: community-3f2b8c1e-7a44-4d0b-9c2e-5b1f0a6d9e21
kind: manager_promise
topic: Beleuchtung
outcome: Die defekte Lampe im Treppenhaus ist ersetzt.
responsible_id: contact-9a1d2c3b-4e5f-4a6b-8c7d-0e1f2a3b4c5d
promised_on: 2026-11-02
due_on: 2026-11-30
status: open
source: Mail
next_step: Bei der Verwaltung nachfragen, ob der Elektriker beauftragt ist.
---
```

Darunter darf beliebiger Text stehen. Er gehört dem Menschen, bis auf den Abschnitt „Verlauf“.

## Abschnitt „Verlauf“

Der Verlauf ([[PBI-12 - Verlauf nachvollziehen]], [[ENT-06 - Verlaufseintrag]]) steht im Text der Notiz unter der Überschrift `## Verlauf`, bis zur nächsten Überschrift der Ebene 1 oder 2. Je Eintrag ein Listenpunkt: der Tag, an dem es geschah (`?`, wenn er unbekannt ist), der Text, dann Inline-Felder in dieser Reihenfolge:

```markdown
## Verlauf

- 2026-11-20 Anfrage per Mail an die Verwaltung [kind:: request] [actor:: board] [source:: Mail] [recorded:: 2026-11-21] [id:: a1b2c3d4]
- 2026-11-25 Lampe ist ersetzt [kind:: status_change] [actor:: board] [status:: done] [source:: Foto per Mail] [recorded:: 2026-11-26] [id:: b2c3d4e5]
```

| Feld | Pflicht | Regel |
| --- | --- | --- |
| `kind` | ja | `request`, `acknowledgement`, `reply`, `new_date`, `partial`, `fulfilment`, `dispatch`, `status_change`, `assessment`, `note`, `split` (Aufteilung) oder `merge` (Zusammenführung). |
| `actor` | ja | `board` (der Beirat) oder die `id` eines Kontakts. |
| `status` | bei `status_change` und bestätigter `fulfilment` | Der neue Bearbeitungsstand. |
| `previous` | bei `new_date` | Der bisherige Termin, `none` ohne einen. |
| `related` | bei `split` und `merge` | Die `id`s der betroffenen Vorgänge, durch Leerzeichen getrennt: bei `split` die Teile, bei `merge` im Ziel die Dublette und in der Dublette das Ziel. |
| `source` | nein | Die Quelle in Kurzform. |
| `source_id` | bei verknüpfter Quelle | ID der Quelle desselben Vorgangs und derselben Gemeinschaft nach [[DV-05 - Quelle v1]]. |
| `due_on` | bei bestätigter Terminannahme | Der ausdrücklich akzeptierte neue Termin. |
| `remaining` | bei erfasster Teillieferung | Der Teil, der noch offen ist. Der Eintragstext beschreibt die belegte Lieferung. |
| `expected_outcome` | bei bestätigter Erfüllung | Das erwartete Ergebnis, auf das sich die Bestätigung bezog. `&`, `[` und `]` werden als `&amp;`, `&#91;` und `&#93;` gespeichert. |
| `corrects` | nein | Die `id` des Eintrags, den dieser korrigiert. |
| `recorded` | ja | Der Tag, an dem der Eintrag erfasst wurde. Er ersetzt nie den Tag des Geschehens. |
| `id` | ja | Acht Zeichen, eindeutig im Vorgang. |

- Neue Einträge stehen hinter dem letzten Eintrag des Abschnitts. Wenn der Abschnitt fehlt, legt das Plugin ihn am Ende des Textes an. Eine gewöhnliche Korrektur hängt einen neuen Eintrag mit `corrects` an. Der alte erscheint als „korrigiert“.
- [[PBI-27 - Unnötige private Inhalte entfernen]] erlaubt, ausgewählten Freitext aus einer manuell erfassten Anfrage oder Notiz zu entfernen. Eintrag, Kennung, Inline-Felder und der übrige Vorgangstext bleiben erhalten. Auswahl und Aufbewahrungsentscheidung werden gegen den aktuell gelesenen Inhalt geprüft. Die Vorgangsnotiz hält die Entscheidung in `retention_history` fest. Dessen Format entspricht [[DV-05 - Quelle v1]] mit `target: history-text` und `entry_id`.
- Eine Terminänderung schreibt `due_on`, `due_kind`, `due_source` und `due_checked` (ein leerer Wert wird entfernt) und den Eintrag `new_date` mit dem bisherigen Termin in einem Schritt; sie verlangt einen Anlass. Die Wiedervorlage `follow_up_on` bleibt unberührt ([[PBI-09 - Termin und Wiedervorlage trennen]]).
- Ein Statuswechsel schreibt `status`, `done_on` (bei `done` gesetzt, sonst entfernt) und den Eintrag `status_change` in einem Schritt. Erledigt und hinfällig verlangen Anlass und Quelle, jeder Wechsel einen Anlass ([[PBI-08 - Bearbeitungsstand bewusst ändern]]).
- „Reaktion einordnen“ hängt `acknowledgement`, `reply`, `new_date`, `partial` oder `fulfilment` an. Der Beirat gibt die Herkunft an oder verknüpft eine passende Quellennotiz. Die bestätigte Terminannahme schreibt den bestätigten Zusagetermin, seine Herkunft und `reply_date_accepted_on` zusammen mit dem `new_date`-Eintrag. Die bestätigte vollständige Erfüllung schreibt `status: done` und `done_on` zusammen mit dem `fulfilment`-Eintrag. Empfangsbestätigung, Antwort und Teillieferung ergänzen den Verlauf.
- Vertragliche und formelle Fristen sowie Beirats- und gesetzliche Fristen werden über die Terminpflege erfasst. Empfangsbestätigung, Antwort und Teillieferung dürfen einen unbekannten Ereignistag haben. Bei bestätigter Erfüllung erfasst der Beirat den Tag ausdrücklich.
- „Eintrag hinzufügen“ erfasst Anfragen und Notizen. Die Korrekturfunktion kann sich auf jeden bestehenden Eintrag beziehen. Die dokumentierten Reaktionsarten sind weiterhin im Verlauf lesbar.
- PBI-36 liest für die Zeitraumauswertung die Geschehensdaten und den sichtbaren Quellenbezug dieser Einträge. `recorded` beschreibt die Erfassung; `due_on` beschreibt das zugesagte Zieldatum. Die Dauer verwendet die Geschehensdaten der gewählten Ereignisse. Eine gewöhnliche Änderung des Terminfelds belegt keine Zusage.
- Eckige Klammern im Text schreibt das Plugin als runde, damit sie nicht als Feld gelesen werden; der Text ist eine Zeile.
- Eine Zeile im Abschnitt, die das Plugin nicht lesen kann (etwa von Hand ohne Felder geschrieben), bleibt und erscheint, wie sie ist. Text außerhalb des Abschnitts gehört dem Menschen.

## Schlüssel

Pflicht sind `schema`, `id`, `number`, `community_id`, `kind`, `topic`, `outcome`, `responsible_id`, `status`, `source` und `next_step`. Ein leerer Wert zählt als fehlend.

| Schlüssel | Typ | Regel | Beispiel |
| --- | --- | --- | --- |
| `schema` | Text | Genau `weg-manager.matter/v1`. | `weg-manager.matter/v1` |
| `id` | Text | `matter-` und eine UUID in Kleinbuchstaben. Einmal vergeben, nie geändert. Andere Notizen verweisen mit `matter_id` darauf. | `matter-5d6e…` |
| `number` | Zahl | Ganze Zahl ab 1, eine Folge über alle Gemeinschaften. Angezeigt mit dem Kürzel der Gemeinschaft und dreistellig: „AW 041“. | `41` |
| `community_id` | Text | Die `id` genau einer Gemeinschaft ([[DV-01 - Gemeinschaft v1]]). | `community-3f2b…` |
| `kind` | Text | `manager_promise`, `third_party_promise`, `board_deadline`, `legal_deadline`, `question` oder `board_task`. | `manager_promise` |
| `topic` | Text | Eine Zeile, höchstens 80 Zeichen. Bündelt Vorgänge, ohne ihren Stand zu verbinden. | `Beleuchtung` |
| `outcome` | Text | Eine Zeile, höchstens 300 Zeichen: das eine erwartete Ergebnis. Bestimmt den Dateinamen. | |
| `responsible_id` | Text | Die `id` des verantwortlichen Kontakts ([[DV-02 - Kontakt v1]]). | `contact-9a1d…` |
| `promised_on` | Datum, optional | `JJJJ-MM-TT`: wann zugesagt wurde. | `2026-11-02` |
| `due_on` | Datum, optional | `JJJJ-MM-TT`: der geltende Termin. Fehlt er bei einem offenen Vorgang, zeigt das Plugin „Termin erfragen“. | `2026-11-30` |
| `due_kind` | Text, optional | Was der Termin ist: `promise` (Zusage), `contractual` (vertraglich), `formal_deadline` (angegebene formelle Frist), `requested_reply` (gewünschte Antwort). | `promise` |
| `due_source` | Text, optional | Wer den Termin genannt hat und wo, eine Zeile, höchstens 100 Zeichen. | `Mail der Verwaltung` |
| `due_checked` | Text, optional | `confirmed` (bestätigt), `proposed` (vorgeschlagen) oder `unknown`. | `confirmed` |
| `reply_date_accepted_on` | Datum, optional | Lokaler Kalendertag der letzten ausdrücklichen Terminannahme. Für die neue Eskalationsprüfung zählen dokumentierte Versandtage nach diesem Tag. | `2026-11-30` |
| `follow_up_on` | Datum, optional | `JJJJ-MM-TT`: eigene Wiedervorlage. Ändert nie `due_on`. | `2026-11-20` |
| `status` | Text | `open`, `unclear`, `done` oder `obsolete`. | `open` |
| `done_on` | Datum, optional | `JJJJ-MM-TT`. Pflicht bei `status: done`, sonst leer. | `2026-12-01` |
| `source` | Text | Eine Zeile, höchstens 100 Zeichen: Mail, Protokoll, Versammlung, Gespräch. `unknown` ist als sichtbare Quellenlücke erlaubt. | `Mail` |
| `next_step` | Text | Eine Zeile, höchstens 300 Zeichen: die konkrete nächste Handlung. | |
| `message_ref` | Text, optional | Kennung einer Nachricht in einem beliebigen Postfach, eine Zeile. | |
| `link` | Text, optional | Ein Pfad im Vault oder eine Adresse, eine Zeile. | |
| `urgency` | Text, optional | Manuelle Einstufung in „Lage“ als `urgent` (hervorheben) oder `deferred` (zurückstufen). Ohne Einstufung ergibt sich die Hervorhebung aus dem Termin. | `urgent` |
| `urgency_reason` | Text, optional | Grund der Hervorhebung als `signature`, `building_issue`, `cost` oder `other`. | `signature` |
| `urgency_note` | Text, optional | Erläuterung in einer Zeile mit höchstens 300 Zeichen. Bei einer Zurückstufung und beim Grund `other` ist die Erläuterung erforderlich. | `Unterlagen werden bis zur Sitzung benötigt.` |
| `preferred_offer_id` | Referenz, optional | Konkret bevorzugte Angebotsfassung desselben Vorgangs nach [[DV-20 - Angebot v1]]. | |
| `preferred_offer_reason` | Text, optional | Begründung der internen Präferenz, höchstens 2000 Zeichen. | |
| `preferred_offer_basis` | Text, optional | SHA-256-Prüfsumme der geprüften Angebotsfassung und ihres Belegs für die Erkennung späterer Änderungen. | |
| `split_from_id` | Text, optional | Bei einem Teil: die `id` des aufgeteilten Vorgangs ([[PBI-06 - Sammelvorgänge aufteilen]]). | `matter-5d6e…` |
| `split_into_ids` | Liste, optional | Beim aufgeteilten Vorgang: die `id`s seiner Teile. Er steht dann auf `obsolete`. | |
| `merged_into_id` | Text, optional | Bei einer Dublette: die `id` des Vorgangs, in den sie zusammengeführt wurde ([[PBI-07 - Dubletten zusammenführen]]). Sie steht dann auf `obsolete`. | |
| `merged_from_ids` | Liste, optional | Beim Ziel: die `id`s der Dubletten, die in ihn zusammengeführt wurden. | |

## Identität, Nummer und Version

- Die Identität ist allein `id`. Die Nummer ist lesbar, nicht die Identität.
- Beim Anlegen vergibt das Plugin die höchste `number` aller Vorgänge im Vault plus eins. Haben nach einem Sync zwei Vorgänge dieselbe Nummer, zeigt das Plugin `number.duplicate` an beiden; der Mensch gibt einem eine neue. Eine Nummer wird nie neu vergeben, solange ein Vorgang sie trägt.
- Ein Vorgang wird nie gelöscht.
- `v1` ist die Version dieses Vertrags; eine Notiz mit höherer Version zeigt das Plugin schreibgeschützt.
- Die Schlüssel `due_kind`, `due_source`, `due_checked` und das Verlaufsfeld `previous` kamen am 26.11.2026 dazu, vor dem ersten Release mit Vorgängen; sie sind optional und bleiben deshalb in `v1`.
- „Heute“ und damit „überfällig“ zählt das Plugin in Europe/Berlin: Ein Termin ohne Uhrzeit ist ab dem Folgetag dort überfällig.
- „Woche“ verwendet `due_on` mit seinem Prüfstand für den geltenden Vorgangstermin. Ein tatsächlich kommunizierter Antworttermin gehört zur [[DV-13 - Eskalationszuordnung v1]]. Die eigene Wiedervorlage in `follow_up_on` startet keine Reaktionsfrist.
- Bei einer ausdrücklichen Terminannahme beginnt eine neue Eskalationsprüfung. Der lokale Annahmetag ordnet frühere und gleich datierte Versandbelege dem bisherigen Prüfungslauf zu. Bei gewöhnlicher Terminpflege gilt der neu eingetragene Vorgangstermin. Der letzte Annahmetag ordnet die älteren Belege weiterhin ein.

## Ablage und Dateiname

Fälligkeit (`due_on`) und Wiedervorlage (`follow_up_on`) können einzeln als Kalendermomentaufnahme nach [[DV-23 - Kalendermomentaufnahme v1]] exportiert werden.

- Neue Vorgänge legt das Plugin in `<Wurzelordner>/Vorgänge/` an, gefunden wie bei [[DV-01 - Gemeinschaft v1]].
- Der Dateiname ist das Ergebnis, `Die defekte Lampe im Treppenhaus ist ersetzt.md`, mit denselben Regeln wie bei [[DV-01 - Gemeinschaft v1]] (ersetzte Zeichen, ` (2)` bei Kollision, höchstens 255 Bytes); bleibt davon nichts übrig, heißt die Datei `Vorgang <Nummer>`. Ändert sich das Ergebnis im Plugin, folgt der Dateiname, solange die Datei noch den alten trägt.

## Was das Plugin schreibt

- Beim Anlegen: `schema`, `id` und die Felder in der Reihenfolge der Tabelle, nur die mit Wert. Der Text darunter bleibt leer.
- Beim Speichern nur die geänderten Felder, je Feld zusammengeführt mit einer Änderung außerhalb des Plugins wie bei [[DV-01 - Gemeinschaft v1]]. Unbekannte Schlüssel, Kommentare, Zeilenenden und der Text darunter bleiben.
- Der Prüfvermerk („überfällig“, „Termin erfragen“) wird berechnet und nie gespeichert.
- Eine Dringlichkeitseinstufung aus „Lage“ schreibt ausschließlich `urgency`, `urgency_reason` und `urgency_note`. Zurücksetzen entfernt diese Felder. Die Ansicht zeigt die erfasste Frist auch nach einer begründeten Zurückstufung. Die Auswahl für die Wochenarbeit folgt ihren eigenen Regeln ([[PBI-24 - Zwischendurch Dringlichkeit prüfen]]).
- Die Angebotspräferenz speichert die Fassung, Begründung und geprüfte Grundlage gemeinsam im Vorgang. Eine Überarbeitung des Angebots hat eine neue Kennung und ändert die gespeicherte Präferenz erst nach einer erneuten bewussten Auswahl.
- Beim Aufteilen legt das Plugin die Teile an, mit neuen Nummern ab der höchsten + 1, der Gemeinschaft, Art, Thema und Quelle des Ursprungs und `split_from_id`; danach setzt es am Ursprung `status: obsolete`, `split_into_ids` und einen Eintrag `split` im Verlauf. Beim Zusammenführen übernimmt das Ziel die gewählten Werte der Dublette, `merged_from_ids` und einen Eintrag `merge`; die Dublette erhält `status: obsolete`, `merged_into_id` und ebenfalls einen Eintrag `merge`. Jeder Verlauf bleibt in seiner Notiz.

## Probleme

| Problem (Code) | Wann | Was das Plugin tut |
| --- | --- | --- |
| `field.missing` | Ein Pflichtschlüssel fehlt oder ist leer. | Zeigt das Problem am Feld; im Formular reparierbar. |
| `number.invalid` | Keine ganze Zahl ab 1. | Wie oben. |
| `number.duplicate` | Ein anderer Vorgang hat dieselbe Nummer. | Zeigt es an beiden; die Nummer ist im Formular änderbar. |
| `number.taken` | Nur beim Speichern: Die eingegebene Nummer hat schon ein anderer Vorgang. | Zeigt das Problem am Feld und schreibt nichts. |
| `field.reference`, `reference.missing` | `community_id`, `responsible_id`, `split_from_id` oder `merged_into_id` ist keine `id` des passenden Typs; `reference.missing`, wenn `community_id` oder `responsible_id` keinen vorhandenen Datensatz nennt. | Wie oben. |
| `field.references` | `split_into_ids` oder `merged_from_ids` ist keine Liste von Vorgangs-`id`s. | Wie oben. |
| `kind.unknown`, `status.unknown` | Kein Wert der Liste. | Wie oben. |
| `topic.invalid`, `outcome.invalid`, `source.invalid`, `next-step.invalid`, `message-ref.invalid`, `link.invalid` | Kein Text, leer, zu lang oder mehrzeilig. | Wie oben. |
| `outcome.too-long` | Nur beim Speichern: Der Dateiname hätte mehr als 255 Bytes. | Zeigt das Problem am Feld und schreibt nichts. |
| `field.date` | Ein Datum ist kein gültiger Tag `JJJJ-MM-TT`. | Wie oben. |
| `due-kind.unknown`, `due-checked.unknown` | Kein Wert der Liste. | Wie oben. |
| `due-source.invalid` | Kein Text, leer, zu lang oder mehrzeilig. | Wie oben. |
| `done-on.missing` | `status: done` ohne `done_on`. | Wie oben. |
| `done-on.not-done` | `done_on` bei einem Status außer `done`. | Wie oben. |
| `schema.newer`, `id.*`, `schema.malformed`, `frontmatter.unreadable` | Wie bei [[DV-01 - Gemeinschaft v1]]. | Wie dort. |

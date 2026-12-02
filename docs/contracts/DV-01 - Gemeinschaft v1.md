---
type: FileContract
id: DV-01
contract: weg-manager.community/v1
status: gültig
entities:
  - "[[docs/entities/ENT-01 - Gemeinschaft]]"
requirements:
  - "[[PBI-56 - Gemeinschaften als Notizen anlegen, bearbeiten und wechseln]]"
  - "[[PBI-18 - Nachrichten je Gemeinschaft bündeln]]"
---

# DV-01 · Dateivertrag Gemeinschaft (`weg-manager.community/v1`)

Eine Gemeinschaft (eine WEG, ihre Tiefgarage) ist genau eine Markdown-Notiz mit YAML-Frontmatter. Die Notiz ist der einzige Speicher der Gemeinschaft ([[K-14 - Markdown und Frontmatter als offene Datengrundlage]], [[DF-22 - Notizen als maßgeblicher Datenbestand]]). Menschen und Agenten dürfen sie ohne Plugin anlegen und ändern, wenn sie diesen Vertrag einhalten. Die Schlüssel und Werte-Codes sind englisch, der Text darum deutsch (ADR 0006, ADR 0007).

## Beispiel

```yaml
---
schema: weg-manager.community/v1
id: community-3f2b8c1e-7a44-4d0b-9c2e-5b1f0a6d9e21
name: Ahornweg 12
short_code: AW
color: teal
kind: WEG
unit_label: Einheiten
---
```

Darunter darf beliebiger Text stehen. Er gehört dem Menschen.

## Schlüssel

Die Identität und Einordnung der Gemeinschaft sind Pflicht. Die Angaben des Beiratsprofils sind freiwillig. Ein leerer Wert zählt als fehlend.

| Schlüssel | Typ | Regel | Beispiel |
| --- | --- | --- | --- |
| `schema` | Text | Genau `weg-manager.community/v1`. Erkennt die Notiz als Gemeinschaft, egal in welchem Ordner sie liegt. | `weg-manager.community/v1` |
| `id` | Text | `community-` und eine UUID in Kleinbuchstaben. Einmal vergeben, nie geändert. | `community-3f2b8c1e-7a44-4d0b-9c2e-5b1f0a6d9e21` |
| `name` | Text | Eine Zeile, nicht leer, höchstens 100 Zeichen. So, wie der Mensch ihn schreibt. Der Dateiname, der daraus wird, darf mit ` (100).md` höchstens 255 Bytes in UTF-8 haben (siehe unten). | `Ahornweg 12` |
| `short_code` | Text | 2 bis 5 Zeichen, nur `A`–`Z` und `0`–`9`, in Großbuchstaben. Unter allen Gemeinschaften eindeutig. Änderbar seit 23.11.2026 ([[PBI-78 - Kürzel einer Gemeinschaft nachträglich ändern]]); andere Notizen verweisen über die `id`, nie über das Kürzel. | `AW` |
| `color` | Text | Ein Name der Palette: `teal`, `violet`, `blue`, `rust`, `slate`, `amber`, `pink`, `olive`. Jede Gemeinschaft eine andere Farbe. Die Farbtöne je Theme legt das Plugin fest. `cyan` war bis 22.11.2026 ein Name der Palette und gilt jetzt als unbekannt (`color.unknown`): das Plugin ersetzt ihn nicht von selbst, der Mensch wählt eine Farbe und speichert neu. | `teal` |
| `kind` | Text | Die Art in eigenen Worten. Eine Zeile, nicht leer, höchstens 50 Zeichen. Aus ihr folgt weder Rechtsform noch Befugnis. | `WEG`, `Tiefgarage` |
| `unit_label` | Text | Wie die Gemeinschaft ihre Einheiten nennt. Eine Zeile, nicht leer, höchstens 50 Zeichen. | `Einheiten`, `Stellplätze` |
| `board_name` | Text, optional | Eigener Name für neue Entwürfe, eine Zeile mit höchstens 100 Zeichen. | |
| `board_role` | Text, optional | Eigene Rolle für neue Entwürfe, eine Zeile mit höchstens 100 Zeichen. | `Beirat` |
| `closing_de` | Text, optional | Deutsche Grußformel. | `Viele Grüße` |
| `closing_en` | Text, optional | Englische Grußformel. | `Kind regards` |

Das Beiratsprofil wird in den Einstellungen der jeweiligen Gemeinschaft gepflegt. Neue Sammelentwürfe speichern eine Kopie der vorhandenen Angaben. Ältere Gemeinschaftsnotizen ohne Profil bleiben gültig. Siehe [[DV-09 - Sammelentwurf v1]].

## Identität und Version

- Die Identität ist allein `id`. Der Dateiname und der Ordner sind für Menschen und dürfen sich ändern; andere Notizen verweisen später mit `community_id` auf die `id`.
- `v1` ist die Version dieses Vertrags. Eine Notiz mit höherer Version (`v2`) stammt aus einer neueren Plugin-Version. Dieses Plugin zeigt sie schreibgeschützt und schreibt sie nie.
- Der Wechsel von `cyan` zu `amber` am 22.11.2026 ändert nur die Werte des Feldes `color`, nicht die Schlüssel, und liegt vor dem ersten Release; er bleibt deshalb in `v1`, ohne Migrationsschritt (eine Migration würde die Farbe still ändern).

## Ablage und Dateiname

- Das Plugin legt neue Gemeinschaften in `<Wurzelordner>/Gemeinschaften/` an. Der Wurzelordner ist die Einstellung `rootFolder`, vorgegeben `WEG Manager`. Beginnt der Name eines seiner Ordner mit einem Punkt, ist er ungültig und es gilt die Vorgabe, weil Obsidian versteckte Ordner nicht einliest. Der Ordnername `Gemeinschaften` ist in jeder Sprache deutsch, weil ein Vault zwischen Geräten geteilt wird.
- Beide Ordner findet das Plugin unabhängig von Groß- und Kleinschreibung und Unicode-Form, Ordner für Ordner: Gibt es `weg manager/gemeinschaften/`, legt es dort an und schreibt den Pfad so, wie der Vault ihn schreibt. Gibt es mehrere Ordner, die sich nur darin unterscheiden (das erlaubt nur ein Linux-Datenträger), gilt der genau so geschriebene, sonst der erste in Zeichenfolge. Derselbe Ordner gilt als Wurzelordner, wenn das Plugin unlesbare Notizen sucht.
- Der Dateiname ist der Name der Gemeinschaft. Zeichen, die ein Dateiname oder ein Wikilink nicht tragen kann (`\ / : * ? " < > | # ^ [ ]` und Steuerzeichen), werden je Folge durch einen Bindestrich ersetzt. Mehrere Leerzeichen werden zu einem; Punkte und Leerzeichen am Anfang und Ende fallen weg. Bleibt nichts übrig, heißt die Datei wie das Kürzel. Aus `Ahornweg 12/14` wird `Ahornweg 12-14.md`; `name` behält `Ahornweg 12/14`.
- Ist der Name im Ordner schon vergeben (auch in anderer Groß- und Kleinschreibung), heißt die Datei `Name (2).md`, `Name (3).md` und so weiter, bis `Name (100).md`.
- Der Dateiname hat höchstens 255 Bytes in UTF-8, die Grenze von Linux und macOS, gerechnet mit ` (100)` und `.md`. Ein Umlaut zählt zwei Bytes, ein chinesisches oder japanisches Zeichen drei: 100 solche Zeichen passen nicht. Einen solchen Namen nimmt das Formular nicht an (`name.too-long`, am Feld). Eine Notiz, die ihn schon trägt, bleibt gültig und lässt sich speichern, solange der Name gleich bleibt.
- Ändert der Mensch im Plugin den Namen, benennt das Plugin die Datei mit um, solange sie noch den Namen trägt, den das Plugin ihr gegeben hat (der alte Name, auch mit Zusatz ` (2)`). Hat der Mensch der Datei einen eigenen Namen gegeben, bleibt dieser. Klappt das Umbenennen nicht, bleibt die gespeicherte Notiz, wo sie ist.

## Was das Plugin schreibt

- Beim Anlegen: `schema`, `id` und die angegebenen Felder in dieser Reihenfolge, der Text darunter leer.
- In der Einrichtung wird die Liste der Gemeinschaften vor dem Anlegen geprüft. Die Notiz entsteht erst nach Bestätigung mit dem geprüften Namen und Ablageort. Bei einer Kollision bleiben die Angaben zur erneuten Prüfung erhalten.
- Beim Speichern nur die Felder, die der Mensch im Formular geändert hat. Ein Feld, das er nicht angefasst hat, bleibt, wie es in der Notiz steht, auch mit Leerzeichen am Anfang oder Ende; ein geändertes Feld schreibt das Plugin ohne sie. Wurde ein Feld inzwischen außerhalb des Plugins geändert, gilt die Änderung des Feldes, das nur eine Seite geändert hat. Haben beide Seiten dasselbe Feld verschieden geändert, schreibt das Plugin nichts und lässt den Menschen je Feld wählen ([[DF-23 - Externe Bearbeitung ohne stilles Überschreiben]]).
- Unbekannte Schlüssel, ihre Reihenfolge und der Text unter dem Frontmatter bleiben unverändert.
- Das Plugin ändert nur die Zeilen der Schlüssel, die es schreibt. Kommentare, Anführungszeichen und Zahlenformen (`01067`), die Zeilenenden (LF oder CRLF) und ein BOM am Dateianfang bleiben, wie sie sind. Ein Frontmatter, das es so nicht ändern kann (etwa mit Ankern oder in einer Zeile `{…}`), schreibt es nicht und sagt es dem Menschen.
- Ein Kommentar am Ende einer Zeile, die das Plugin schreibt (`kind: WEG # Art`), bleibt hinter dem neuen Wert stehen, mit den Leerzeichen davor (`kind: Haus # Art`). Wird der Wert eine Liste, bleibt der Kommentar in der Zeile des Schlüssels. Ein `#` in Anführungszeichen oder ohne Leerzeichen davor ist kein Kommentar. Kommentare in den weiteren Zeilen eines mehrzeiligen Werts (etwa an Listeneinträgen) gehören zum Wert und werden mit ihm ersetzt.
- Entfernt das Plugin einen Schlüssel, gehen seine Zeilen mit ihren Kommentaren. Kommentarzeilen davor und danach bleiben.
- Das Frontmatter endet an der ersten Zeile, die mit `---` beginnt, so liest es Obsidian. Das Plugin schreibt in eine Notiz, deren Abschlusszeile `---`, `---` mit Leerzeichen oder Tabs dahinter oder `----` ist, und lässt diese Zeile, wie sie ist. Andere Abschlusszeilen (`-----`, `---- `, `--- Text`) schreibt es nicht und sagt es dem Menschen.
- Löschen legt die Notiz in den Papierkorb, den der Mensch in Obsidian eingestellt hat.
- Welche Gemeinschaft gerade ausgewählt ist, steht nicht in der Notiz. Das Plugin merkt es sich je Gerät.

## Was Menschen und Agenten ändern dürfen

- Die Felder für Name, Kürzel, Farbe, Art, Einheitenbezeichnung und Beiratsprofil nach den Regeln oben.
- Dateiname und Ordner frei; die Notiz bleibt dieselbe Gemeinschaft.
- Den Text unter dem Frontmatter frei, und eigene zusätzliche Schlüssel.
- Neue Gemeinschaften, mit einer neuen `id` und einem Kürzel, das noch keine andere Gemeinschaft hat.
- Nicht ändern: `id` und `schema`. `short_code` darf sich ändern, solange keine andere Gemeinschaft dasselbe hat.

## Probleme

Eine Notiz, die den Vertrag bricht, wird nie still repariert. Das Plugin zeigt sie mit dem Problem an; die übrigen Gemeinschaften bleiben davon unberührt. Eine Gemeinschaft mit einem Problem bietet der Gemeinschaftswechsel nicht an, bis sie repariert ist (ADR 0008, Nachtrag vom 22.11.2026).

| Problem (Code) | Wann | Was das Plugin tut |
| --- | --- | --- |
| `field.missing` | Ein Schlüssel fehlt oder ist leer. | Zeigt das Problem am Feld; im Formular reparierbar. |
| `name.invalid`, `kind.invalid`, `unit-label.invalid` | Kein Text, leer, zu lang oder mehrzeilig. | Wie oben. |
| `name.too-long` | Nur beim Speichern eines neuen oder geänderten Namens: Der Dateiname hätte mehr als 255 Bytes. | Zeigt das Problem am Feld und schreibt nichts. |
| `short-code.invalid` | Nicht 2 bis 5 Zeichen aus `A`–`Z` und `0`–`9`, etwa in Kleinbuchstaben. | Wie oben; das Kürzel ist dann im Formular änderbar. |
| `short-code.duplicate` | Eine andere Gemeinschaft hat dasselbe Kürzel. | Zeigt es an beiden; das Kürzel ist im Formular änderbar. |
| `color.unknown` | Kein Name der Palette, auch nicht das frühere `cyan`. | Wie oben; die Notiz wird nicht umgeschrieben, bis der Mensch eine Farbe wählt und speichert. |
| `schema.newer` | Höhere Version als `v1`. | Schreibgeschützt, Felder werden nicht gelesen; „In Obsidian öffnen“. |
| `id.missing`, `id.malformed`, `id.other-type` | `id` fehlt, hat nicht die Form `community-<uuid>` oder gehört zu einem anderen Typ. | Schreibgeschützt. |
| `id.duplicate` | Eine andere Notiz hat dieselbe `id`. | Beide schreibgeschützt; der Hinweis nennt den Pfad der anderen Notiz. |
| `schema.malformed` | `schema` beginnt mit `weg-manager.`, hat aber nicht die Form `weg-manager.<typ>/v<n>`. | Unter „Andere Notizen von WEG Manager“, mit „In Obsidian öffnen“. |
| `frontmatter.unreadable` | Das Frontmatter ist kein gültiges YAML; nur im Wurzelordner erkennbar. | Unter „Andere Notizen von WEG Manager“, mit „In Obsidian öffnen“. |

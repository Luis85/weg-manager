import type { NotesCatalog } from "./catalog";

/** German, du-form: first the cause, then the action (handoff HO-06). */
export const notesDe: NotesCatalog = {
  fileContracts: {
    title: "Dateiverträge",
    detail:
      "Speichere die Markdown-Verträge und den Leitfaden im Vault. Damit kannst du die Notizen auch mit einem gewöhnlichen Texteditor lesen und bearbeiten.",
    save: "Dateiverträge als ZIP speichern",
    saving: "Dateiverträge werden gepackt …",
    saved: "ZIP gespeichert.",
  },
  errors: {
    emptyBackup: {
      title: "Keine Dateien zur Sicherung",
      detail:
        "Der Arbeitsbereich ist leer. Lege zuerst einen Datensatz an oder prüfe den Arbeitsordner.",
    },
    changedBackup: {
      title: "Sicherungsumfang geändert",
      detail:
        "Die Dateiauswahl oder ein Originalverweis hat sich geändert. Prüfe eine neue Vorschau.",
    },
    workspaceRestore: {
      title: "Wiederherstellung nicht möglich",
      detail: {
        archive:
          "Die Sicherung lässt sich nicht prüfen. Wähle eine lesbare ZIP-Sicherung von WEG Manager.",
        root: "Der Arbeitsordner im Ziel-Vault passt nicht zur Sicherung. Verwende einen Vault mit demselben konfigurierten Arbeitsordner.",
        destination:
          "Der Ziel-Vault enthält Dateien oder Ordner, die mit dieser Wiederherstellung kollidieren. Öffne einen leeren Vault oder wähle die Sicherung einer bereits begonnenen Wiederherstellung.",
        changed: "Der Zielbestand hat sich seit der Vorschau geändert. Prüfe die Sicherung erneut.",
        unconfirmed:
          "Du hast die Vorschau noch nicht bestätigt. Prüfe die Sicherung und bestätige die Wiederherstellung.",
        interrupted:
          "Die Wiederherstellung wurde unterbrochen. Prüfe dieselbe ZIP-Sicherung erneut, bevor du mit den fehlenden Dateien fortfährst.",
      },
    },
    invalidArchive: {
      title: "ZIP konnte nicht erstellt werden",
      detail:
        "Die Auswahl enthält unzulässige Pfade oder überschreitet die ZIP-Grenzen. Prüfe die ausgewählten Dateien.",
    },
    notFound: {
      title: "Notiz nicht gefunden",
      detail: "Die Notiz wurde verschoben oder gelöscht. Prüfe, ob sie noch im Vault liegt.",
    },
    pathTaken: {
      title: "Name schon vergeben",
      detail: "Im Ordner gibt es schon eine Notiz mit diesem Namen. Wähle einen anderen Namen.",
    },
    invalidName: {
      title: "Name nicht möglich",
      detail: {
        empty: "Der Name ist leer. Gib einen Namen ein.",
        "forbidden-character":
          "Der Name enthält ein Zeichen, das in Dateinamen nicht vorkommen darf, etwa einen Schrägstrich oder Doppelpunkt. Entferne es.",
        "leading-dot":
          "Der Name beginnt mit einem Punkt, dann blendet Obsidian die Notiz aus. Entferne den Punkt.",
      },
    },
    unreadable: {
      title: "Eigenschaften nicht lesbar",
      detail:
        "Die Eigenschaften oben in der Notiz sind fehlerhaft geschrieben, deshalb kann WEG Manager sie nicht ändern. Öffne die Notiz, korrigiere die Eigenschaften und speichere dann erneut.",
    },
    write: {
      title: "Notiz nicht gespeichert",
      detail: "Obsidian konnte die Notiz nicht schreiben. Versuche es erneut.",
    },
    trash: {
      title: "Notiz nicht gelöscht",
      detail: "Obsidian konnte die Notiz nicht in den Papierkorb verschieben. Versuche es erneut.",
    },
    localRemove: {
      title: "Original nicht entfernt",
      detail:
        "Die Datei liegt jetzt im Vault, aber das Original außerhalb ließ sich nicht entfernen. Lösche es selbst, wenn du es nicht mehr brauchst.",
    },
    open: {
      title: "Notiz nicht geöffnet",
      detail: "Obsidian konnte die Notiz nicht in einem Tab öffnen. Versuche es erneut.",
    },
    editConflict: {
      title: "Notiz geändert, während du bearbeitet hast",
      detail:
        "Die Notiz wurde auch außerhalb dieses Formulars geändert, in Angaben, die du bearbeitet hast. Wähle je Angabe den Wert, der gelten soll, und speichere erneut.",
    },
    writeRefused: {
      title: "Speichern nicht möglich",
      detail: {
        "other-type":
          "Die Notiz ist inzwischen kein Datensatz dieses Typs mehr. Prüfe ihre Eigenschaft „schema“ in Obsidian.",
        "newer-version":
          "Die Notiz wurde inzwischen mit einer neueren Version von WEG Manager gespeichert, etwa auf einem anderen Gerät. Aktualisiere WEG Manager und öffne sie dann erneut.",
        identity:
          "Die Kennung („id“) der Notiz wurde geändert, sie gehört jetzt zu einem anderen Datensatz. Schließe das Formular und öffne es erneut.",
        "duplicate-id":
          "Eine andere Notiz hat dieselbe Kennung („id“), deshalb ist unklar, welche gemeint ist. Lösche die doppelte Notiz in Obsidian und versuche es dann erneut.",
        "migration-failed":
          "Die Notiz ließ sich nicht auf die aktuelle Version umstellen. Öffne die Notiz und prüfe ihre Eigenschaften.",
        layout:
          "Die Eigenschaften der Notiz sind so geschrieben, dass WEG Manager sie nicht ändern kann, ohne auch andere Zeilen zu ändern. Schreibe in Obsidian jede Eigenschaft als eigene Zeile „schlüssel: wert“ zwischen zwei Zeilen „---“ und speichere dann erneut.",
      },
    },
    indexRead: {
      title: "Notizen nicht gelesen",
      detail:
        "Obsidian konnte nicht alle Notizen lesen, deshalb ist die Liste vielleicht unvollständig. Versuche es erneut.",
    },
  },
  openNote: {
    label: "In Obsidian öffnen",
    labelFor: (name) => `${name} in Obsidian öffnen`,
  },
  conflict: {
    title: "Notiz geändert, während du bearbeitet hast",
    detail:
      "Diese Angaben wurden auch außerhalb dieses Formulars geändert, etwa auf einem anderen Gerät. Wähle je Angabe den Wert, der gelten soll, und speichere.",
    loaded: (value) => `Beim Öffnen: ${value}`,
    mine: (value) => `Deine Eingabe: ${value}`,
    theirs: (value) => `Jetzt in der Notiz: ${value}`,
    apply: "Auswahl speichern",
    empty: "(leer)",
    checked: "Ja",
    unchecked: "Nein",
  },
  deletion: {
    detail: (name) =>
      `„${name}“ wird in Obsidians Papierkorb verschoben. Dort kannst du die Notiz wiederherstellen.`,
    confirm: "In den Papierkorb verschieben",
    cancel: "Abbrechen",
  },
  discard: {
    title: "Eingaben verwerfen?",
    detail:
      "Deine Eingaben in diesem Formular sind noch nicht gespeichert. Wenn du sie verwirfst, sind sie verloren.",
    confirm: "Verwerfen",
    keep: "Weiter bearbeiten",
  },
  backup: {
    title: "Sicherung",
    intro:
      "Sichere deinen Arbeitsbereich lokal als ZIP. Prüfe vorher die Dateien und fehlenden Originale.",
    scope:
      "Dieses Archiv ist für deinen eigenen Bestand. Empfängerpakete erstellst du beim geprüften Ausgabestand.",
    preview: "Sicherungsumfang prüfen",
    loading: "Arbeitsbereich wird geprüft …",
    selection: (root, count) =>
      `Arbeitsordner ${root} · ${count} ${count === 1 ? "Datei" : "Dateien"}`,
    files: "Enthaltene Dateien",
    missing: "Fehlende Originale",
    empty: "Der Arbeitsbereich enthält keine Dateien zur Sicherung.",
    save: "Sicherung speichern",
    saveIncomplete: "Sicherung ohne fehlende Originale speichern",
    saved: "Sicherung gespeichert",
  },
  restore: {
    title: "Sicherung wiederherstellen",
    chooseFile: "ZIP-Sicherung auswählen",
    targetHint:
      "Wähle die ZIP-Datei von außerhalb des Ziel-Vaults. Verwende einen leeren Vault mit demselben Arbeitsordner oder setze dieselbe unterbrochene Wiederherstellung fort. WEG Manager ergänzt fehlende Dateien an ihren ursprünglichen Pfaden.",
    preview: "Sicherung prüfen",
    reading: "Sicherung wird geprüft …",
    applying: "Dateien werden wiederhergestellt …",
    root: "Arbeitsordner",
    createdOn: "Gesichert am",
    total: "Dateien in der Sicherung",
    present: "Bereits vorhanden",
    pending: "Wiederherzustellen",
    missing: "Fehlende Originale in der Sicherung",
    confirm:
      "Ich habe die Vorschau geprüft und möchte die Dateien an ihren ursprünglichen Pfaden wiederherstellen.",
    confirmIncomplete:
      "Ich möchte die verfügbaren Dateien trotz der angezeigten fehlenden Originale wiederherstellen.",
    apply: "Wiederherstellen",
    done: (count) =>
      count === 0
        ? "Alle Dateien der Sicherung sind vorhanden."
        : `${count} ${count === 1 ? "Datei" : "Dateien"} wiederhergestellt.`,
  },
  dataIssues: {
    title: "Datenprobleme",
    intro:
      "Hier stehen Notizen von WEG Manager, die das Plugin nicht lesen oder keinem Typ zuordnen kann. Öffne eine Notiz in Obsidian und korrigiere sie dort.",
    loading: "Notizen werden geprüft …",
    none: "Alle Notizen von WEG Manager lassen sich lesen.",
    otherNotes: "Andere Notizen von WEG Manager",
    count: (notes) => (notes === 1 ? "1 Notiz" : `${notes} Notizen`),
  },
  notices: {
    created: (name) => `„${name}“ angelegt`,
    saved: (name) => `„${name}“ gespeichert`,
    deleted: (name) => `„${name}“ in den Papierkorb verschoben`,
  },
  recordIssues: {
    "schema.malformed": () =>
      "Die Eigenschaft „schema“ ist falsch geschrieben, deshalb ist die Notiz schreibgeschützt. Öffne die Notiz und korrigiere „schema“.",
    "schema.newer": () =>
      "Die Notiz wurde mit einer neueren Version von WEG Manager gespeichert, etwa auf einem anderen Gerät, deshalb ist sie hier schreibgeschützt. Aktualisiere WEG Manager, um sie zu bearbeiten.",
    "migration.failed": () =>
      "Die Notiz ließ sich nicht auf die aktuelle Version umstellen, deshalb ist sie schreibgeschützt. Öffne die Notiz und prüfe ihre Eigenschaften.",
    "id.missing": () =>
      "Die Notiz hat keine Eigenschaft „id“, deshalb ist sie schreibgeschützt. Stelle die „id“ in Obsidian wieder her, etwa aus einer Sicherung.",
    "id.malformed": () =>
      "Die Eigenschaft „id“ der Notiz ist ungültig, deshalb ist sie schreibgeschützt. Stelle die ursprüngliche „id“ in Obsidian wieder her.",
    "id.other-type": () =>
      "Die „id“ der Notiz gehört zu einem anderen Typ, deshalb ist sie schreibgeschützt. Prüfe „schema“ und „id“ in Obsidian.",
    "id.duplicate": ({ other }) =>
      `Die Notiz „${other}“ hat dieselbe „id“, deshalb sind beide schreibgeschützt. Lösche die doppelte Notiz in Obsidian.`,
  },
  fieldIssues: {
    "field.missing": (label) => `„${label}“ fehlt. Gib einen Wert ein.`,
    "field.text": (label) => `„${label}“ ist kein Text. Gib einen Text ein.`,
    "field.number": (label) => `„${label}“ ist keine Zahl. Gib eine Zahl ein.`,
    "field.checkbox": (label) =>
      `„${label}“ ist kein Ja-oder-Nein-Wert. Setze das Häkchen oder entferne es.`,
    "field.date": (label) =>
      `„${label}“ ist kein gültiges Datum. Gib ein Datum im Format JJJJ-MM-TT ein.`,
    "field.list": (label) => `„${label}“ ist keine Liste von Texten. Gib eine Liste ein.`,
    "field.reference": (label) =>
      `„${label}“ ist kein gültiger Verweis auf einen Datensatz. Wähle den Datensatz neu aus.`,
    "field.references": (label) =>
      `„${label}“ enthält einen ungültigen Verweis auf einen Datensatz. Wähle die Datensätze neu aus.`,
  },
  referenceIssues: {
    "reference.missing": ({ id }, label) =>
      `„${label}“ verweist auf einen Datensatz, den es nicht gibt („${id}“). Stelle seine Notiz wieder her oder entferne den Verweis.`,
  },
  unindexedIssues: {
    "schema.malformed": () =>
      "Die Eigenschaft „schema“ ist falsch geschrieben, deshalb kann WEG Manager die Notiz keinem Typ zuordnen. Öffne die Notiz und korrigiere „schema“.",
    "schema.unknown-type": ({ type }) =>
      `Die Notiz ist als Typ „${type}“ markiert, den diese Version von WEG Manager nicht kennt. Aktualisiere WEG Manager oder korrigiere „schema“ in Obsidian.`,
    "frontmatter.unreadable": () =>
      "Die Eigenschaften oben in der Notiz sind fehlerhaft geschrieben, deshalb kann WEG Manager sie nicht lesen. Öffne die Notiz und korrigiere die Eigenschaften.",
  },
};

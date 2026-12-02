import { sourceLineIssues, type SourcesCatalog } from "./sources-catalog";
import { classificationDe } from "./source-classification";

const oneLine = (label: string, max: number) =>
  `Gib für „${label}“ eine Zeile mit höchstens ${max} Zeichen ein.`;

/** German, du-form: first the cause, then the action (handoff HO-06). */
export const sourcesDe: SourcesCatalog = {
  classification: classificationDe,
  recovery: {
    title: "Unterbrochene Quellenerfassung",
    savedTitle: "Quelle gespeichert",
    saved: "Die Quellennotiz und ihre Kopien liegen im Vault.",
    running: "Die Quellenerfassung läuft.",
    waiting: "Die Eingaben stehen in dieser Plugin-Sitzung zur Wiederaufnahme bereit.",
    originals: "Ausgewählte Originale",
    copies: "Bereits im Vault",
    remaining: "Originale, die noch außerhalb des Vaults liegen",
    resume: "Erfassung fortsetzen",
    retryMove: "Verbliebene Originale verschieben",
    keepOutside: "Originale außerhalb belassen",
    discard: "Erfassung verwerfen",
    discardDetail:
      "Der Zwischenstand dieser Erfassung wird verworfen. Bereits kopierte Dateien bleiben im Vault.",
    errors: {
      pending: {
        title: "Quellenerfassung bereits begonnen",
        detail: "Für diesen Vorgang gibt es einen Zwischenstand. Setze die Erfassung dort fort.",
      },
      missing: {
        title: "Zwischenstand fehlt",
        detail: "Für diesen Vorgang gibt es keine unterbrochene Erfassung. Prüfe seine Quellen.",
      },
      "changed-copy": {
        title: "Quellennotiz oder Kopie im Vault geändert",
        detail:
          "Die gespeicherte Quelle, ein Dateiverweis oder eine Kopie fehlt oder hat sich geändert. Prüfe den Bestand in Obsidian.",
      },
      scope: {
        title: "Quellenerfassung angehalten",
        detail:
          "Vorgang und Gemeinschaft lassen sich nicht mehr wie beim Start zuordnen. Prüfe den Vorgang in Obsidian.",
      },
    },
  },
  kinds: {
    mail: "Mail",
    letter: "Brief",
    portal: "Portalnachricht",
    conversation: "Gespräch",
    meeting: "Versammlung",
    document: "Dokument",
    other: "Sonstiges",
  },
  fields: {
    subject: "Betreff",
    kind: "Art",
    community_id: "Gemeinschaft",
    matter_ids: "Vorgänge",
    received_on: "Eingegangen am",
    origin: "Herkunft",
    message_ref: "Nachrichtenkennung",
    link: "Quellenlink",
    files: "Originale",
    portal_reviewed_on: "Portalquelle geprüft am",
    classification_history: "Verlauf der Einstufung",
  },
  missing: {
    subject: "Gib einen Betreff ein.",
    kind: "Wähle eine Art.",
    community_id: "Wähle eine Gemeinschaft.",
    origin: "Gib an, woher die Quelle kommt, etwa „Mail der Verwaltung“.",
  },
  issues: {
    ...sourceLineIssues(oneLine),
    "kind.unknown": () => "Diese Art kennt das Plugin nicht. Wähle eine aus der Liste.",
    "matter.other-community": () =>
      "Ein Vorgang gehört zu einer anderen Gemeinschaft. Ordne nur Vorgänge dieser Gemeinschaft zu.",
  },
  title: "Quellen",
  none: "Noch keine Quelle zu diesem Vorgang.",
  add: "Quelle erfassen",
  form: {
    title: "Quelle erfassen",
    text: "Nachrichtentext oder Gesprächsnotiz",
    textHint: "Füge den Text ein oder schreibe auf, was gesagt wurde.",
    originHint: "Wer hat es wem geschickt oder gesagt, etwa „Mail der Verwaltung an den Beirat“.",
    linkHint: "Eine Webadresse oder ein Pfad im Vault.",
    pick: "Originaldateien",
    pickHint: "Du kannst mehrere Dateien wählen, auch von außerhalb des Vaults.",
    picking: "Originaldateien werden geprüft.",
    fileReadError: {
      title: "Originaldateien nicht gelesen",
      detail: "Mindestens eine Datei ließ sich nicht lesen. Wähle die Originaldateien erneut aus.",
    },
    copy: "In den Quellenordner kopieren",
    move: "In den Quellenordner verschieben",
    moveHint: "Das Original außerhalb wird entfernt, sobald die Kopie im Vault liegt.",
    moveUnavailable: "Verschieben geht nur am Desktop; die Dateien werden kopiert.",
    targets: "Die Dateien werden so abgelegt:",
    save: "Erfassen",
    cancel: "Abbrechen",
  },
  openFile: "In Obsidian öffnen",
  openFileLabel: (name) => `${name} in Obsidian öffnen`,
  missingFile: "Datei fehlt",
  noText: "Kein Text erfasst.",
  received: (day) => `eingegangen ${day}`,
  error: {
    title: "Quelle nicht erfasst",
    detail:
      "Einige Angaben fehlen oder passen nicht. Korrigiere die markierten Felder und erfasse erneut.",
  },
};

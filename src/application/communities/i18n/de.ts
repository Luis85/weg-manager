import { LABEL_MAX_LENGTH, NAME_MAX_LENGTH } from "../../../domain/communities";
import type { CommunitiesCatalog } from "./catalog";

const oneLine = (label: string, max: number) =>
  `Gib für „${label}“ eine Zeile mit höchstens ${max} Zeichen ein.`;

/** German, du-form: first the cause, then the action (handoff HO-06). */
export const communitiesDe: CommunitiesCatalog = {
  route: "Gemeinschaften",
  screen: {
    title: "Gemeinschaften",
    intro: (folder) => `Jede Gemeinschaft ist eine Notiz im Ordner „${folder}“.`,
    add: "Gemeinschaft anlegen",
    loading: "Gemeinschaften werden geladen …",
    empty: "Hier erscheinen deine Gemeinschaften, etwa eine WEG und ihre Tiefgarage.",
    edit: "Bearbeiten",
    remove: "Löschen",
    editLabel: (name) => `${name} bearbeiten`,
    removeLabel: (name) => `${name} löschen`,
    readOnly: "Schreibgeschützt",
    selected: "Aktuell",
    summary: (kind, unitLabel) => `${kind} (${unitLabel})`,
  },
  fields: {
    name: "Name",
    short_code: "Kürzel",
    color: "Farbe",
    kind: "Art",
    unit_label: "Einheitenbezeichnung",
    board_name: "Name des Beirats",
    board_role: "Rolle des Beirats",
    closing_de: "Grußformel auf Deutsch",
    closing_en: "Grußformel auf Englisch",
  },
  boardProfile: "Beiratsprofil für neue Sammelentwürfe",
  noShortCode: "?",
  shortCodeHint: "2 bis 5 Buchstaben oder Ziffern, z. B. AW.",
  unitLabelHelp: "Wie die Einheiten heißen, z. B. Einheiten oder Stellplätze.",
  colors: {
    teal: "Petrol",
    violet: "Violett",
    blue: "Blau",
    rust: "Rostrot",
    slate: "Schiefergrau",
    amber: "Bernstein",
    pink: "Pink",
    olive: "Oliv",
  },
  colorTaken: (color) => `${color}, schon vergeben`,
  preview: "Vorschau",
  builtInKinds: [
    { kind: "WEG", unit_label: "Einheiten" },
    { kind: "Tiefgarage", unit_label: "Stellplätze" },
  ],
  suggestions: "Vorschläge:",
  suggestion: ({ kind, unit_label }) => `${kind} · ${unit_label}`,
  form: {
    createTitle: "Neue Gemeinschaft",
    editTitle: "Gemeinschaft bearbeiten",
    save: "Speichern",
    cancel: "Abbrechen",
  },
  deletion: { title: "Gemeinschaft löschen" },
  switcher: {
    label: "Gemeinschaft",
    loading: "Wird geladen …",
    choose: "Wähle die Gemeinschaft, in der du arbeitest.",
    none: "Noch keine Gemeinschaft",
    unavailable:
      "Keine Gemeinschaft ist wählbar, solange ihre Angaben nicht stimmen. Korrigiere sie unter „Gemeinschaften“.",
  },
  missing: {
    name: "Gib einen Namen ein.",
    short_code: "Gib ein Kürzel ein.",
    color: "Wähle eine Farbe.",
    kind: "Gib eine Art ein oder wähle einen Vorschlag.",
    unit_label: "Gib an, wie die Einheiten heißen.",
  },
  issues: {
    "name.invalid": (_, label) => oneLine(label, NAME_MAX_LENGTH),
    "board-profile.invalid": (_, label) => oneLine(label, NAME_MAX_LENGTH),
    "name.too-long": (_, label) =>
      `„${label}“ ergibt einen zu langen Dateinamen, weil manche Zeichen mehr Platz brauchen. Kürze den Namen.`,
    "name.taken": () => "Unter diesem Namen gibt es schon eine Notiz. Wähle einen anderen Namen.",
    "short-code.invalid": () => "Das Kürzel braucht 2 bis 5 Buchstaben (A–Z) oder Ziffern.",
    "short-code.taken": ({ value, other }) =>
      `„${other}“ hat schon das Kürzel ${value}. Wähle ein anderes.`,
    "short-code.duplicate": ({ value, other }) =>
      `„${other}“ hat dasselbe Kürzel ${value}. Gib einer der beiden ein anderes Kürzel.`,
    "color.unknown": ({ value }) =>
      `Die gespeicherte Farbe „${value}“ gibt es nicht. Wähle eine Farbe.`,
    "color.taken": () => "Eine andere Gemeinschaft hat diese Farbe schon. Wähle eine andere.",
    "kind.invalid": (_, label) => oneLine(label, LABEL_MAX_LENGTH),
    "unit-label.invalid": (_, label) => oneLine(label, LABEL_MAX_LENGTH),
  },
  errors: {
    invalid: {
      title: "Gemeinschaft nicht gespeichert",
      detail:
        "Einige Angaben fehlen oder passen nicht. Korrigiere die markierten Felder und speichere erneut.",
    },
    setupReviewChanged: {
      title: "Vault-Stand geändert",
      detail: "Deine Eingaben sind erhalten. Prüfe die Angaben erneut, bevor du sie anlegst.",
    },
  },
  setup: {
    title: "WEG Manager einrichten",
    intro:
      "Behalte deine Arbeit als Beirat Woche für Woche im Griff. Alles liegt als Notizen in deinem Vault, ohne Konto und ohne KI.",
    progress: "Fortschritt der Einrichtung",
    entryStep: "Gemeinschaften",
    reviewStep: "Prüfen",
    entryHeading: "Für welche Gemeinschaft bist du Beirat?",
    reviewHeading: "Gemeinschaften prüfen",
    detailsHeading: "Angaben ändern",
    nameExample: "z. B. Wohnanlage Lindenstraße 12",
    added: "Erfasste Gemeinschaften",
    more: "Weitere Gemeinschaft hinzufügen",
    moreHint: "Etwa eure Tiefgarage.",
    review: "Prüfen",
    back: "Zurück zu den Gemeinschaften",
    edit: "Ändern",
    editLabel: (name) => `Angaben für ${name} ändern`,
    remove: "Entfernen",
    removeLabel: (name) => `${name} aus der Einrichtung entfernen`,
    saveEntry: "Angaben übernehmen",
    saveDetails: "Übernehmen und prüfen",
    location: (folder) => `Die Notizen liegen in „${folder}“.`,
    beforeWrite: "Erst beim Anlegen entstehen die Notizen. Alles lässt sich später ändern.",
    create: (count) => (count === 1 ? "Gemeinschaft anlegen" : `${count} Gemeinschaften anlegen`),
    creating: "Gemeinschaften werden angelegt …",
    created: "Angelegt",
    needsReview: "Angaben prüfen",
    existing: "In deinem Vault gibt es jetzt eine gültige Gemeinschaft.",
    overview: "Zur Lage",
    continueSetup: "Einrichtung fortsetzen",
    broken: "Einige Gemeinschaftsnotizen brauchen Prüfung.",
    openIssues: "Datenprobleme öffnen",
    openCommunities: "Gemeinschaften öffnen",
  },
};

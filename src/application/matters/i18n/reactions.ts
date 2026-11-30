import type { ReactionIssue, ReactionKind } from "../../../domain/matters";

export type ReactionsCatalog = {
  readonly open: string;
  readonly chooseKind: string;
  readonly kind: string;
  readonly kinds: Readonly<Record<ReactionKind, string>>;
  readonly text: string;
  readonly delivered: string;
  readonly proof: string;
  readonly date: string;
  readonly source: string;
  readonly chooseOrigin: string;
  readonly missingSource: string;
  readonly sourceChanged: string;
  readonly sourceLoading: string;
  readonly origin: string;
  readonly due: string;
  readonly remaining: string;
  readonly outcome: string;
  readonly accept: string;
  readonly confirm: string;
  readonly save: string;
  readonly saved: string;
  readonly fulfilled: string;
  readonly issues: Readonly<Record<ReactionIssue["code"], string>>;
  readonly errors: Readonly<
    Record<"field" | "scope" | "stale", { readonly title: string; readonly detail: string }>
  >;
};

export const reactionsDe: ReactionsCatalog = {
  open: "Reaktion einordnen",
  chooseKind: "Bitte wählen",
  kind: "Art der Reaktion",
  kinds: {
    acknowledgement: "Bestätigung ohne Termin",
    reply: "Antwort",
    new_date: "Neuen Termin akzeptieren",
    partial: "Teillieferung",
    fulfilment: "Erfüllung",
  },
  text: "Was wurde mitgeteilt?",
  delivered: "Belegter gelieferter Teil",
  proof: "Nachweis der Erfüllung",
  date: "Tag der Reaktion",
  source: "Quelle",
  chooseOrigin: "Herkunft eingeben",
  missingSource: "Verknüpfte Quelle nicht verfügbar",
  sourceChanged: "Die gewählte Quelle hat sich geändert. Prüfe die Quelle und wähle sie erneut.",
  sourceLoading: "Quelle wird gelesen …",
  origin: "Herkunft der Reaktion",
  due: "Akzeptierter Termin",
  remaining: "Offener Rest",
  outcome: "Erwartetes Ergebnis",
  accept: "Ich akzeptiere den neuen Termin.",
  confirm: "Ich bestätige, dass das erwartete Ergebnis erfüllt ist.",
  save: "Reaktion speichern",
  saved: "Reaktion im Vorgangsverlauf erfasst.",
  fulfilled: "Erfüllung erfasst und Vorgang erledigt.",
  issues: {
    "kind.invalid": "Wähle die Art der Reaktion.",
    "text.missing": "Halte fest, was belegt oder mitgeteilt wurde.",
    "text.invalid": "Gib den Text in einer kurzen Zeile ein.",
    "occurred-on.invalid": "Gib ein gültiges Datum ein.",
    "occurred-on.required": "Gib den Tag der Erfüllung an.",
    "occurred-on.future": "Der Tag der Reaktion darf nicht in der Zukunft liegen.",
    "source.invalid": "Wähle eine Quelle dieses Vorgangs.",
    "source.required": "Wähle eine verknüpfte Quelle oder gib die Herkunft an.",
    "source.exclusive": "Wähle eine Quelle oder eine Herkunft.",
    "source-origin.invalid": "Gib die Herkunft in einer kurzen Zeile an.",
    "due-on.required": "Gib den akzeptierten Termin an.",
    "due-on.invalid": "Gib ein gültiges Datum ein.",
    "remaining.required": "Halte fest, was noch offen ist.",
    "remaining.invalid": "Gib den offenen Rest in einer kurzen Zeile an.",
    "confirmation.required": "Bestätige die Auswahl ausdrücklich.",
  },
  errors: {
    field: { title: "Reaktion unvollständig", detail: "Prüfe die Angaben im Dialog." },
    scope: {
      title: "Vorgang oder Quelle nicht verfügbar",
      detail: "Prüfe den Vorgang und wähle eine dafür verknüpfte Quelle.",
    },
    stale: {
      title: "Vorgang oder Quelle wurde geändert",
      detail: "Öffne den Dialog erneut und prüfe die aktuellen Angaben.",
    },
  },
};

export const reactionsEn: ReactionsCatalog = {
  open: "Classify reaction",
  chooseKind: "Select a reaction",
  kind: "Reaction type",
  kinds: {
    acknowledgement: "Acknowledgement without a date",
    reply: "Reply",
    new_date: "Accept a new date",
    partial: "Partial delivery",
    fulfilment: "Fulfilment",
  },
  text: "What was communicated?",
  delivered: "Evidence of what was delivered",
  proof: "Evidence of fulfilment",
  date: "Reaction date",
  source: "Source",
  chooseOrigin: "Enter the origin",
  missingSource: "Linked source unavailable",
  sourceChanged: "The selected source has changed. Check the source and select it again.",
  sourceLoading: "Reading the source …",
  origin: "Origin of the reaction",
  due: "Accepted date",
  remaining: "Work still open",
  outcome: "Expected outcome",
  accept: "I accept the new date.",
  confirm: "I confirm that the expected outcome has been fulfilled.",
  save: "Save reaction",
  saved: "Reaction recorded in the matter history.",
  fulfilled: "Fulfilment recorded and matter marked done.",
  issues: {
    "kind.invalid": "Choose the type of reaction.",
    "text.missing": "Record what was evidenced or communicated.",
    "text.invalid": "Enter the text on one short line.",
    "occurred-on.invalid": "Enter a valid date.",
    "occurred-on.required": "Enter the date of fulfilment.",
    "occurred-on.future": "The reaction date cannot be in the future.",
    "source.invalid": "Choose a source linked to this matter.",
    "source.required": "Choose a linked source or enter its origin.",
    "source.exclusive": "Choose a source or enter its origin.",
    "source-origin.invalid": "Enter the origin on one short line.",
    "due-on.required": "Enter the date you accepted.",
    "due-on.invalid": "Enter a valid date.",
    "remaining.required": "Record what is still open.",
    "remaining.invalid": "Enter the open work on one short line.",
    "confirmation.required": "Confirm your choice explicitly.",
  },
  errors: {
    field: { title: "Reaction is incomplete", detail: "Check the information in the dialog." },
    scope: {
      title: "Matter or source unavailable",
      detail: "Check the matter and choose a source linked to it.",
    },
    stale: {
      title: "Matter or source has changed",
      detail: "Reopen the dialog and check the current information.",
    },
  },
};

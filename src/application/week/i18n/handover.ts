import type { HandoverIssue } from "../../../domain/week";

type HandoverCatalog = {
  readonly title: string;
  readonly last: string;
  readonly none: string;
  readonly unavailable: string;
  readonly incomplete: string;
  readonly loading: string;
  readonly open: string;
  readonly showOverall: string;
  readonly showScoped: string;
  readonly overall: string;
  readonly scoped: string;
  readonly unknownCommunity: string;
  readonly matterUnavailable: string;
  readonly context: string;
  readonly contextHidden: string;
  readonly contextHelp: string;
  readonly focusText: string;
  readonly focusMatter: string;
  readonly newNeed: string;
  readonly community: string;
  readonly chooseCommunity: string;
  readonly addFocus: string;
  focus(n: number): string;
  removeFocus(n: number): string;
  readonly focusHelp: string;
  readonly confirm: string;
  readonly saved: string;
  confirmed(day: string): string;
  readonly issues: Readonly<Record<HandoverIssue["code"], string>>;
  readonly errors: Readonly<
    Record<"field" | "scope" | "stale", { readonly title: string; readonly detail: string }>
  >;
};

export const handoverDe: HandoverCatalog = {
  title: "Übergabe",
  last: "Letzte bestätigte Übergabe",
  none: "Keine bestätigte Übergabe",
  unavailable: "Die letzte Übergabe konnte nicht vollständig gelesen werden.",
  incomplete: "Mindestens eine weitere passende Übergabe ist nicht lesbar.",
  loading: "Übergabe wird gelesen …",
  open: "Übergabe vorbereiten",
  showOverall: "Gesamtübergabe anzeigen",
  showScoped: "Übergabe der Gemeinschaft anzeigen",
  overall: "Gesamtübergabe",
  scoped: "Übergabe der Gemeinschaft",
  unknownCommunity: "Gemeinschaft nicht verfügbar",
  matterUnavailable: "Vorgang nicht verfügbar",
  context: "Kontextnotiz",
  contextHidden: "Gemeinsamer Kontext ist in der Gesamtübergabe sichtbar.",
  contextHelp: "Bei mehreren Gemeinschaften erscheint die gemeinsame Notiz in der Gesamtübergabe.",
  focusText: "Schwerpunkt",
  focusMatter: "Vorgangsbezug",
  newNeed: "Neuer Bedarf ohne Vorgang",
  community: "Gemeinschaft",
  chooseCommunity: "Gemeinschaft wählen",
  addFocus: "Schwerpunkt hinzufügen",
  focus: (n) => `Schwerpunkt ${n}`,
  removeFocus: (n) => `Schwerpunkt ${n} entfernen`,
  focusHelp:
    "Halte bis zu drei konkrete Schwerpunkte fest. Wähle je Schwerpunkt einen Vorgang oder eine Gemeinschaft.",
  confirm: "Übergabe bestätigen",
  saved: "Übergabe bestätigt.",
  confirmed: (day) => `Bestätigt am ${day}`,
  issues: {
    "focus.too-many": "Verwende höchstens drei Schwerpunkte.",
    "focus.text.required": "Beschreibe den Schwerpunkt konkret.",
    "focus.text.invalid": "Gib den Schwerpunkt in einer kurzen Zeile ein.",
    "focus.community.required": "Wähle eine Gemeinschaft für den neuen Bedarf.",
    "focus.community.invalid": "Wähle eine gültige Gemeinschaft für diesen Schwerpunkt.",
    "focus.matter.invalid": "Wähle einen verfügbaren Vorgang.",
    "community.required": "Wähle die Gemeinschaft für die Kontextnotiz.",
    "community.invalid": "Wähle eine gültige Gemeinschaft.",
    "handover.empty": "Erfasse mindestens einen Schwerpunkt oder eine Kontextnotiz.",
  },
  errors: {
    field: { title: "Übergabe unvollständig", detail: "Prüfe die Angaben im Formular." },
    scope: {
      title: "Zuordnung nicht verfügbar",
      detail: "Prüfe Gemeinschaften und Vorgangsbezüge.",
    },
    stale: {
      title: "Übergabe oder Zuordnung hat sich geändert",
      detail: "Prüfe die Notizen und öffne die Ansicht erneut.",
    },
  },
};

export const handoverEn: HandoverCatalog = {
  title: "Handover",
  last: "Last confirmed handover",
  none: "No confirmed handover",
  unavailable: "The last handover could not be read in full.",
  incomplete: "At least one other relevant handover could not be read.",
  loading: "Reading the handover …",
  open: "Prepare handover",
  showOverall: "Show overall handover",
  showScoped: "Show community handover",
  overall: "Overall handover",
  scoped: "Community handover",
  unknownCommunity: "Community unavailable",
  matterUnavailable: "Matter unavailable",
  context: "Context note",
  contextHidden: "Shared context is visible in the overall handover.",
  contextHelp:
    "When several communities are involved, shared context appears in the overall handover.",
  focusText: "Focus item",
  focusMatter: "Linked matter",
  newNeed: "New need without a matter",
  community: "Community",
  chooseCommunity: "Choose a community",
  addFocus: "Add focus item",
  focus: (n) => `Focus item ${n}`,
  removeFocus: (n) => `Remove focus item ${n}`,
  focusHelp:
    "Record up to three specific focus items. Choose a matter or a community for each one.",
  confirm: "Confirm handover",
  saved: "Handover confirmed.",
  confirmed: (day) => `Confirmed on ${day}`,
  issues: {
    "focus.too-many": "Use up to three focus items.",
    "focus.text.required": "Describe the focus item.",
    "focus.text.invalid": "Enter the focus item on one short line.",
    "focus.community.required": "Choose a community for the new need.",
    "focus.community.invalid": "Choose a valid community for this focus item.",
    "focus.matter.invalid": "Choose an available matter.",
    "community.required": "Choose the community for the context note.",
    "community.invalid": "Choose a valid community.",
    "handover.empty": "Enter at least one focus item or a context note.",
  },
  errors: {
    field: { title: "Handover is incomplete", detail: "Check the form." },
    scope: { title: "Assignment unavailable", detail: "Check the communities and linked matters." },
    stale: {
      title: "Handover or assignment changed",
      detail: "Check the notes and reopen the view.",
    },
  },
};

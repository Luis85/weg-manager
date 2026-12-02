export type AgendaCatalog = {
  readonly title: string;
  readonly purpose: string;
  readonly community: string;
  readonly chooseCommunity: string;
  readonly noCommunity: string;
  readonly cards: string;
  readonly noCards: string;
  readonly loading: string;
  readonly reload: string;
  readonly preview: string;
  readonly previewText: string;
  readonly save: string;
  readonly saved: string;
  readonly selection: string;
  readonly scope: string;
  readonly stale: string;
  readonly labels: {
    readonly overview: string;
    readonly context: string;
    readonly uncertainty: string;
    readonly options: string;
    readonly consequences: string;
    readonly recommendation: string;
    readonly contextSources: string;
    readonly recommendationSources: string;
    readonly resolutionDraft: string;
    readonly resolutionEvidence: string;
    readonly noInformation: string;
    readonly unavailableSource: string;
    readonly asOf: string;
  };
};

export const agendaDe: AgendaCatalog = {
  title: "Versammlungsvorlage",
  purpose: "Interner Arbeitsentwurf für den Beirat",
  community: "Gemeinschaft",
  chooseCommunity: "Gemeinschaft wählen",
  noCommunity: "Lege eine Gemeinschaft an, um eine Versammlungsvorlage vorzubereiten.",
  cards: "Entscheidungskarten auswählen",
  noCards:
    "In dieser Gemeinschaft sind keine offenen oder vertagten Entscheidungskarten verfügbar.",
  loading: "Entscheidungskarten werden geladen …",
  reload: "Entscheidungskarten neu laden",
  preview: "Vorschau erstellen",
  previewText: "Vorschau der Versammlungsvorlage",
  save: "Arbeitsentwurf als Markdown speichern",
  saved: "Versammlungsvorlage gespeichert.",
  selection: "Wähle mindestens eine verfügbare Entscheidungskarte.",
  scope: "Die Gemeinschaft ist nicht mehr verfügbar. Wähle eine gültige Gemeinschaft.",
  stale:
    "Die Grundlage hat sich geändert. Lade die Entscheidungskarten neu und prüfe eine aktuelle Vorschau.",
  labels: {
    overview: "Tagesordnung",
    context: "Anlass",
    uncertainty: "Offene Nachweise",
    options: "Optionen",
    consequences: "Folgen",
    recommendation: "Empfehlung",
    contextSources: "Quellen zum Anlass",
    recommendationSources: "Quellen zur Empfehlung",
    resolutionDraft: "Beschlussentwurf",
    resolutionEvidence: "Nachweis eines gefassten Beschlusses",
    noInformation: "Keine Angabe",
    unavailableSource: "Mindestens eine verknüpfte Quelle ist nicht verfügbar.",
    asOf: "Stand",
  },
};

export const agendaEn: AgendaCatalog = {
  title: "Assembly agenda draft",
  purpose: "Internal working draft for the advisory board",
  community: "Community",
  chooseCommunity: "Choose a community",
  noCommunity: "Set up a community to prepare an assembly agenda draft.",
  cards: "Select decision cards",
  noCards: "This community has no open or deferred decision cards available.",
  loading: "Loading decision cards …",
  reload: "Reload decision cards",
  preview: "Create preview",
  previewText: "Assembly agenda draft preview",
  save: "Save working draft as Markdown",
  saved: "Assembly agenda draft saved.",
  selection: "Select at least one available decision card.",
  scope: "The community is no longer available. Choose a valid community.",
  stale: "The reviewed material has changed. Reload the decision cards and review a new preview.",
  labels: {
    overview: "Agenda",
    context: "Purpose",
    uncertainty: "Outstanding evidence",
    options: "Options",
    consequences: "Consequences",
    recommendation: "Recommendation",
    contextSources: "Sources for the purpose",
    recommendationSources: "Sources for the recommendation",
    resolutionDraft: "Draft resolution",
    resolutionEvidence: "Evidence of an adopted resolution",
    noInformation: "Not specified",
    unavailableSource: "At least one linked source is unavailable.",
    asOf: "As of",
  },
};

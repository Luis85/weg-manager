export type QuarterlyCatalog = {
  readonly title: string;
  readonly community: string;
  readonly chooseCommunity: string;
  readonly year: string;
  readonly invalidYear: string;
  readonly quarter: string;
  readonly quarters: readonly string[];
  readonly loading: string;
  readonly reload: string;
  readonly facts: string;
  readonly noFacts: string;
  readonly carryover: string;
  readonly writing: string;
  readonly german: string;
  readonly english: string;
  readonly selectionRequired: string;
  readonly previewAction: string;
  readonly previewTitle: string;
  readonly reviewGerman: string;
  readonly reviewEnglish: string;
  readonly save: string;
  readonly saved: string;
  readonly errors: Readonly<
    Record<"selection" | "scope" | "stale" | "unreviewed", { title: string; detail: string }>
  >;
};

export const quarterlyDe: QuarterlyCatalog = {
  title: "Quartalsüberblick",
  community: "Gemeinschaft",
  chooseCommunity: "Gemeinschaft wählen",
  year: "Kalenderjahr",
  invalidYear: "Gib ein Kalenderjahr zwischen 1 und 9999 ein.",
  quarter: "Kalenderquartal",
  quarters: ["1 · Januar–März", "2 · April–Juni", "3 · Juli–September", "4 · Oktober–Dezember"],
  loading: "Geprüfte Sachinformationen werden geladen …",
  reload: "Sachinformationen neu laden",
  facts: "Geprüfte Sachinformationen auswählen",
  noFacts:
    "Für diese Gemeinschaft und dieses Quartal sind keine geprüften Sachinformationen verfügbar.",
  carryover: "Übertrag",
  writing: "Verfasse beide Fassungen anhand der ausgewählten Sachinformationen.",
  german: "Deutsche Fassung",
  english: "Englische Fassung",
  selectionRequired: "Wähle mindestens eine Sachinformation und verfasse beide Sprachfassungen.",
  previewAction: "Vorschau erstellen",
  previewTitle: "Gemeinsame Markdown-Vorschau",
  reviewGerman: "Ich habe die deutsche Fassung für den Eigentümerkreis geprüft.",
  reviewEnglish: "Ich habe die englische Fassung für den Eigentümerkreis geprüft.",
  save: "Geprüften Quartalsüberblick speichern",
  saved: "Quartalsüberblick lokal gespeichert.",
  errors: {
    selection: {
      title: "Die Sachinformationen haben sich geändert",
      detail: "Lade die Auswahl neu und prüfe beide Sprachfassungen.",
    },
    scope: {
      title: "Die Gemeinschaft ist nicht mehr verfügbar",
      detail: "Wähle die Gemeinschaft erneut aus und prüfe die Sachinformationen.",
    },
    stale: {
      title: "Die Vorschau ist überholt",
      detail: "Lade die Sachinformationen neu und prüfe beide Sprachfassungen erneut.",
    },
    unreviewed: {
      title: "Die Vorschau ist ungeprüft",
      detail: "Bestätige die aktuelle deutsche und englische Fassung für den Eigentümerkreis.",
    },
  },
};

export const quarterlyEn: QuarterlyCatalog = {
  title: "Quarterly report",
  community: "Community",
  chooseCommunity: "Choose a community",
  year: "Calendar year",
  invalidYear: "Enter a calendar year from 1 to 9999.",
  quarter: "Calendar quarter",
  quarters: ["1 · January–March", "2 · April–June", "3 · July–September", "4 · October–December"],
  loading: "Loading reviewed facts …",
  reload: "Reload reviewed facts",
  facts: "Select reviewed facts",
  noFacts: "There are no reviewed facts for this community and quarter.",
  carryover: "Carryover",
  writing: "Write both editions using the selected facts.",
  german: "German edition",
  english: "English edition",
  selectionRequired: "Select at least one fact and write both language editions.",
  previewAction: "Generate preview",
  previewTitle: "Combined Markdown preview",
  reviewGerman: "I have reviewed the German edition for the owners.",
  reviewEnglish: "I have reviewed the English edition for the owners.",
  save: "Save reviewed quarterly report",
  saved: "Quarterly report saved locally.",
  errors: {
    selection: {
      title: "The facts have changed",
      detail: "Reload the selection and review both language editions.",
    },
    scope: {
      title: "The community is no longer available",
      detail: "Select the community again and review its facts.",
    },
    stale: {
      title: "The preview is out of date",
      detail: "Reload the facts and review both language editions again.",
    },
    unreviewed: {
      title: "The preview has not been reviewed",
      detail: "Confirm the current German and English editions for the owners.",
    },
  },
};

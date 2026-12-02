type QuarterlyReportLabels = {
  readonly title: string;
  readonly community: string;
  readonly recipient: string;
  readonly owners: string;
  readonly quarter: string;
  readonly language: string;
  readonly facts: string;
  readonly carryover: string;
};

/** Every quarterly report carries both languages, independently of the Obsidian UI language. */
export const quarterlyReportLabels = {
  de: {
    title: "Quartalsüberblick",
    community: "Gemeinschaft",
    recipient: "Empfänger",
    owners: "Eigentümerkreis",
    quarter: "Kalenderquartal",
    language: "Deutsch",
    facts: "Geprüfte Sachinformationen",
    carryover: "Übertrag",
  },
  en: {
    title: "Quarterly report",
    community: "Community",
    recipient: "Recipient",
    owners: "Owners",
    quarter: "Calendar quarter",
    language: "English",
    facts: "Reviewed facts",
    carryover: "Carryover",
  },
} satisfies Readonly<Record<"de" | "en", QuarterlyReportLabels>>;

import type { AnalysisMetric } from "../../../domain/overview";

type AnalysisError = { readonly title: string; readonly detail: string };
type AnalysisState = "complete" | "open" | "unknown";

export type PeriodAnalysisCatalog = {
  readonly title: string;
  readonly scope: string;
  readonly community: string;
  readonly chooseCommunity: string;
  readonly from: string;
  readonly to: string;
  readonly run: string;
  readonly loading: string;
  readonly results: string;
  readonly empty: string;
  gaps(count: number): string;
  readonly ranges: Readonly<Record<AnalysisMetric, string>>;
  readonly states: Readonly<Record<AnalysisState, string>>;
  readonly groups: Readonly<Record<AnalysisState, (count: number) => string>>;
  days(value: number): string;
  readonly start: string;
  readonly end: string;
  readonly unknownDate: string;
  readonly missingSource: string;
  readonly pairing: string;
  readonly pairingHelp: string;
  readonly leadTimeHelp: string;
  readonly chooseEvent: string;
  readonly applyPair: string;
  readonly clearPairs: string;
  readonly pairsCleared: string;
  readonly invalidStart: string;
  readonly invalidEnd: string;
  readonly invalidPair: string;
  readonly errors: Readonly<Record<"period" | "scope" | "choice", AnalysisError>>;
};

export const periodAnalysisDe: PeriodAnalysisCatalog = {
  title: "Zeitraumauswertung",
  scope: "Interne Auswertung je Gemeinschaft zum Ende des gewählten Zeitraums.",
  community: "Gemeinschaft",
  chooseCommunity: "Gemeinschaft wählen",
  from: "Zeitraum von",
  to: "Zeitraum bis",
  run: "Zeitraum auswerten",
  loading: "Verlaufsereignisse werden gelesen …",
  results: "Auswertung",
  empty: "Für diesen Zeitraum liegen keine passenden Verlaufsereignisse vor.",
  gaps: (count) =>
    count === 1
      ? "Eine Lücke im Verlauf. Prüfe den Vorgang."
      : `${count} Lücken im Verlauf. Prüfe die Vorgänge.`,
  ranges: {
    acknowledgement: "Anfrage bis Empfangsbestätigung",
    reply: "Anfrage bis sachliche Antwort",
    fulfilment: "Zusage bis Erfüllung",
    leadTime: "Durchlaufzeit Angebot bis Beschluss",
  },
  states: { complete: "Abgeschlossen", open: "Offen am Stichtag", unknown: "Dauer unbekannt" },
  groups: {
    complete: (count) => `Abgeschlossene Paare (${count})`,
    open: (count) => `Offene Fälle (${count})`,
    unknown: (count) => `Unbekannte Dauer (${count})`,
  },
  days: (value) => (value === 1 ? "1 Kalendertag" : `${value} Kalendertage`),
  start: "Erstes Ereignis",
  end: "Zweites Ereignis",
  unknownDate: "Geschehensdatum unbekannt",
  missingSource: "Quelle fehlt",
  pairing: "Ereignisse zuordnen",
  pairingHelp: "Wähle die beiden Verlaufsereignisse, die diesen Zeitraum belegen.",
  leadTimeHelp: "Ordne datierte Verlaufsnotizen mit Quellen dem Angebot und dem Beschluss zu.",
  chooseEvent: "Ereignis wählen",
  applyPair: "Ereignispaar übernehmen",
  clearPairs: "Manuelle Zuordnungen zurücksetzen",
  pairsCleared: "Der Aktenstand hat sich geändert. Prüfe deine Zuordnungen erneut.",
  invalidStart: "Gib ein gültiges Startdatum ein.",
  invalidEnd: "Wähle einen Tag vom Startdatum bis einschließlich heute.",
  invalidPair: "Wähle zwei Ereignisse in zeitlicher Reihenfolge.",
  errors: {
    period: { title: "Zeitraum ungültig", detail: "Prüfe Start und Ende des Zeitraums." },
    scope: { title: "Gemeinschaft nicht verfügbar", detail: "Wähle eine gültige Gemeinschaft." },
    choice: {
      title: "Ereignispaar nicht verfügbar",
      detail: "Prüfe die aktuellen Verlaufsereignisse erneut.",
    },
  },
};

export const periodAnalysisEn: PeriodAnalysisCatalog = {
  title: "Period analysis",
  scope: "Internal analysis for one community as of the end of the selected period.",
  community: "Community",
  chooseCommunity: "Choose a community",
  from: "Period start",
  to: "Period end",
  run: "Analyse period",
  loading: "Reading history events …",
  results: "Analysis",
  empty: "No matching history events are available for this period.",
  gaps: (count) =>
    count === 1
      ? "One history gap. Check the matter."
      : `${count} history gaps. Check the matters.`,
  ranges: {
    acknowledgement: "Request to acknowledgement",
    reply: "Request to substantive reply",
    fulfilment: "Commitment to fulfilment",
    leadTime: "Offer to resolution lead time",
  },
  states: { complete: "Completed", open: "Open at cutoff", unknown: "Duration unknown" },
  groups: {
    complete: (count) => `Completed pairs (${count})`,
    open: (count) => `Open cases (${count})`,
    unknown: (count) => `Unknown duration (${count})`,
  },
  days: (value) => (value === 1 ? "1 calendar day" : `${value} calendar days`),
  start: "First event",
  end: "Second event",
  unknownDate: "Occurrence date unknown",
  missingSource: "Source missing",
  pairing: "Match events",
  pairingHelp: "Choose the two history events that establish this duration.",
  leadTimeHelp: "Match dated history notes with sources to the offer and the resolution.",
  chooseEvent: "Choose an event",
  applyPair: "Apply event pair",
  clearPairs: "Clear manual matches",
  pairsCleared: "The underlying notes changed. Check your manual matches again.",
  invalidStart: "Enter a valid start date.",
  invalidEnd: "Choose a day from the start date through today.",
  invalidPair: "Choose two events in chronological order.",
  errors: {
    period: { title: "Invalid period", detail: "Check the period start and end dates." },
    scope: { title: "Community unavailable", detail: "Choose a valid community." },
    choice: { title: "Event pair unavailable", detail: "Check the current history events again." },
  },
};

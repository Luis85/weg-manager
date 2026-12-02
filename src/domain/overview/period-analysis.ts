import type { EntryKind } from "../matters";
import { isCalendarDate } from "../notes";

const METRICS = ["acknowledgement", "reply", "fulfilment", "leadTime"] as const;
export type AnalysisMetric = (typeof METRICS)[number];

export type AnalysisEvent = {
  readonly id: string;
  readonly occurredOn?: string | undefined;
  readonly text: string;
  readonly source?: { readonly label: string; readonly path?: string };
};

type TimelineEvent = AnalysisEvent & {
  readonly kind: EntryKind;
  readonly commitment: boolean;
  readonly fulfilment: boolean;
};

type MatterIdentity = { readonly matterId: string; readonly matterLabel: string };
export type AnalysisTimeline = MatterIdentity & {
  readonly events: readonly TimelineEvent[];
  readonly closedAtCutoff: boolean;
};
type Series = MatterIdentity & { readonly metric: AnalysisMetric };
type EndpointLists = {
  readonly starts: readonly AnalysisEvent[];
  readonly ends: readonly AnalysisEvent[];
};

export type AnalysisCandidates = Series & EndpointLists;
export type AnalysisChoice = Omit<Series, "matterLabel"> & {
  readonly start: AnalysisEvent;
  readonly end: AnalysisEvent;
};
export type AnalysisRow = Series & {
  readonly state: "complete" | "open" | "unknown";
  readonly start?: AnalysisEvent;
  readonly end?: AnalysisEvent;
  readonly days?: number;
};

type Period = { readonly start: string; readonly end: string };
type Pair = { readonly start: AnalysisEvent; readonly end: AnalysisEvent };
type Projection = {
  readonly rows: readonly AnalysisRow[];
  readonly candidates: readonly AnalysisCandidates[];
};

export const validAnalysisPeriod = (start: string, end: string): boolean =>
  isCalendarDate(start) && isCalendarDate(end) && start <= end;

const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const elapsed = (start: string, end: string) => (dayMs(end) - dayMs(start)) / 86_400_000;

const leadTimeEvidence = ({ kind, source }: TimelineEvent): boolean =>
  kind === "note" && source !== undefined;

const endpointsFor = (events: readonly TimelineEvent[], metric: AnalysisMetric): EndpointLists => {
  switch (metric) {
    case "leadTime": {
      const evidence = events.filter(leadTimeEvidence);
      return { starts: evidence, ends: evidence };
    }
    case "fulfilment":
      return {
        starts: events.filter((event) => event.commitment),
        ends: events.filter((event) => event.fulfilment),
      };
    case "acknowledgement":
    case "reply":
      return {
        starts: events.filter(({ kind }) => kind === "request"),
        ends: events.filter(({ kind }) => kind === metric),
      };
  }
};

const chronological = (start: AnalysisEvent, end: AnalysisEvent) =>
  start.id !== end.id &&
  start.occurredOn !== undefined &&
  end.occurredOn !== undefined &&
  start.occurredOn <= end.occurredOn;

const possiblyAfter = (start: AnalysisEvent, end: AnalysisEvent) =>
  start.occurredOn === undefined || end.occurredOn === undefined || chronological(start, end);

const evidenced = ({ occurredOn, source }: AnalysisEvent) =>
  occurredOn !== undefined && source !== undefined;
const measuredPair = (start: AnalysisEvent, end: AnalysisEvent) =>
  evidenced(start) && evidenced(end) && chronological(start, end);

const inPeriod = (day: string | undefined, period: Period): boolean =>
  day !== undefined && day >= period.start && day <= period.end;

const possiblePairs = (list: EndpointLists): Pair[] =>
  list.starts.flatMap((start) =>
    list.ends.flatMap((end) => (measuredPair(start, end) ? [{ start, end }] : [])),
  );

const without = (list: EndpointLists, pairs: readonly Pair[], metric: AnalysisMetric) => {
  const starts = new Set(pairs.map((pair) => pair.start.id));
  const ends = new Set(pairs.map((pair) => pair.end.id));
  if (metric === "leadTime") {
    const used = new Set([...starts, ...ends]);
    return {
      starts: list.starts.filter(({ id }) => !used.has(id)),
      ends: list.ends.filter(({ id }) => !used.has(id)),
    };
  }
  return {
    starts: list.starts.filter(({ id }) => !starts.has(id)),
    ends: list.ends.filter(({ id }) => !ends.has(id)),
  };
};

const visibleFields = ({ id, occurredOn, text, source }: AnalysisEvent) => [
  id,
  occurredOn,
  text,
  source?.label,
  source?.path,
];

const sameEvidence = (live: AnalysisEvent, shown: AnalysisEvent): boolean => {
  const expected = visibleFields(shown);
  return visibleFields(live).every((part, index) => part === expected[index]);
};

const explicitPairs = (
  list: EndpointLists,
  metric: AnalysisMetric,
  choices: readonly AnalysisChoice[],
  period: Period,
) => {
  const pairs: Pair[] = [];
  let available = list;
  for (const choice of choices) {
    const start = available.starts.find((event) => sameEvidence(event, choice.start));
    const end = available.ends.find((event) => sameEvidence(event, choice.end));
    if (start === undefined || end === undefined || !measuredPair(start, end)) return undefined;
    if (metric === "leadTime" && !inPeriod(end.occurredOn, period)) return undefined;
    const pair = { start, end };
    pairs.push(pair);
    available = without(available, [pair], metric);
  }
  return { pairs, available };
};

const frequencies = (events: readonly AnalysisEvent[]) => {
  const counts = new Map<string, number>();
  for (const { id } of events) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
};

const hasUnverifiedCompetitor = ({ start, end }: Pair, unverified: EndpointLists) =>
  unverified.starts.some((entry) => possiblyAfter(entry, end)) ||
  unverified.ends.some((entry) => possiblyAfter(start, entry));

const certainPairs = (list: EndpointLists, metric: AnalysisMetric) => {
  if (metric === "leadTime") return [];
  const pairs = possiblePairs(list);
  const starts = frequencies(pairs.map((pair) => pair.start));
  const ends = frequencies(pairs.map((pair) => pair.end));
  const unverified = {
    starts: list.starts.filter((event) => !evidenced(event)),
    ends: list.ends.filter((event) => !evidenced(event)),
  };
  return pairs.filter(
    (pair) =>
      starts.get(pair.start.id) === 1 &&
      ends.get(pair.end.id) === 1 &&
      !hasUnverifiedCompetitor(pair, unverified),
  );
};

const byEndpoint = (pairs: readonly Pair[]): EndpointLists => ({
  starts: [...new Set(pairs.map((pair) => pair.start))],
  ends: [...new Set(pairs.map((pair) => pair.end))],
});

const evidenceOrder = (left: AnalysisEvent, right: AnalysisEvent) =>
  (left.occurredOn ?? "").localeCompare(right.occurredOn ?? "");

/** The two extremes suffice because only the same event id can make an otherwise valid date pair unusable. */
const leadCandidates = (events: EndpointLists, period: Period): EndpointLists => {
  const starts = events.starts.filter(evidenced).toSorted(evidenceOrder);
  const ends = events.ends
    .filter((entry) => evidenced(entry) && inPeriod(entry.occurredOn, period))
    .toSorted(evidenceOrder);
  const earliest = starts.slice(0, 2);
  const latest = ends.slice(-2);
  return {
    starts: starts.filter((start) => latest.some((end) => measuredPair(start, end))),
    ends: ends.filter((end) => earliest.some((start) => measuredPair(start, end))),
  };
};

const completedRows = (series: Series, pairs: readonly Pair[], period: Period): AnalysisRow[] =>
  pairs.flatMap(({ start, end }) => {
    const from = start.occurredOn;
    const to = end.occurredOn;
    if (from === undefined || to === undefined || !inPeriod(to, period)) return [];
    return [{ ...series, state: "complete", start, end, days: elapsed(from, to) }];
  });

const pendingStart = (
  series: Series,
  start: AnalysisEvent,
  cutoff: string,
  open: boolean,
): AnalysisRow =>
  open && start.occurredOn !== undefined && start.source !== undefined
    ? { ...series, state: "open", start, days: elapsed(start.occurredOn, cutoff) }
    : { ...series, state: "unknown", start };

const unknownPair = ({ starts, ends }: EndpointLists): Pair | undefined => {
  const [start] = starts;
  const [end] = ends;
  if (starts.length !== 1 || ends.length !== 1 || start === undefined || end === undefined)
    return undefined;
  return possiblyAfter(start, end) && !measuredPair(start, end) ? { start, end } : undefined;
};

const pendingRows = (
  series: Series,
  remaining: EndpointLists,
  period: Period,
  closedAtCutoff: boolean,
) => {
  const pair = unknownPair(remaining);
  if (pair !== undefined) return [{ ...series, ...pair, state: "unknown" as const }];
  const couldClose = (start: AnalysisEvent) =>
    remaining.ends.some((end) => !evidenced(end) && possiblyAfter(start, end));
  const starts = remaining.starts.map((event) =>
    pendingStart(series, event, period.end, !closedAtCutoff && !couldClose(event)),
  );
  const ends = remaining.ends
    .filter(({ occurredOn }) => occurredOn === undefined || inPeriod(occurredOn, period))
    .map((event): AnalysisRow => ({ ...series, state: "unknown", end: event }));
  return [...starts, ...ends];
};

const withoutCandidates = (events: EndpointLists, candidates: EndpointLists): EndpointLists => ({
  starts: events.starts.filter((event) => !candidates.starts.includes(event)),
  ends: events.ends.filter((event) => !candidates.ends.includes(event)),
});

const projectionFor = (
  series: Series,
  events: readonly TimelineEvent[],
  period: Period,
  choices: readonly AnalysisChoice[],
  closedAtCutoff: boolean,
): Projection | undefined => {
  const { metric } = series;
  const chosen = explicitPairs(endpointsFor(events, metric), metric, choices, period);
  if (chosen === undefined) return undefined;
  const automatic = certainPairs(chosen.available, metric);
  const remaining = without(chosen.available, automatic, metric);
  const selectable =
    metric === "leadTime"
      ? leadCandidates(remaining, period)
      : byEndpoint(possiblePairs(remaining));
  const complete = completedRows(series, [...chosen.pairs, ...automatic], period);
  const pending =
    metric === "leadTime"
      ? []
      : pendingRows(series, withoutCandidates(remaining, selectable), period, closedAtCutoff);
  return {
    rows: [...complete, ...pending],
    candidates: selectable.starts.length === 0 ? [] : [{ ...series, ...selectable }],
  };
};

const inScope = (choice: AnalysisChoice, candidate: Series) =>
  choice.matterId === candidate.matterId && choice.metric === candidate.metric;

/** Match only dated, distinct events for one matter and metric. Ambiguity stays in the picker. */
export const analyzePeriod = (
  timelines: readonly AnalysisTimeline[],
  period: Period,
  choices: readonly AnalysisChoice[],
): Projection | undefined => {
  const rows: AnalysisRow[] = [];
  const candidates: AnalysisCandidates[] = [];
  let handled = 0;
  for (const { matterId, matterLabel, events, closedAtCutoff } of timelines) {
    const knownByCutoff = events.filter(
      ({ occurredOn }) => occurredOn === undefined || occurredOn <= period.end,
    );
    for (const metric of METRICS) {
      const series = { matterId, matterLabel, metric };
      const selected = choices.filter((choice) => inScope(choice, series));
      const projection = projectionFor(series, knownByCutoff, period, selected, closedAtCutoff);
      if (projection === undefined) return undefined;
      handled += selected.length;
      rows.push(...projection.rows);
      candidates.push(...projection.candidates);
    }
  }
  return handled === choices.length ? { rows, candidates } : undefined;
};

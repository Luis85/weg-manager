import { Effect, Schema } from "effect";
import { communityType, selectableIds } from "../../domain/communities";
import {
  UNKNOWN_SOURCE,
  correctedIds,
  matterType,
  parseHistory,
  sourceType,
  validRetentionEntryId,
  type HistoryEntry,
  type HistoryLine,
  type MatterStatus,
} from "../../domain/matters";
import { isCalendarDate, type NoteFields, type NoteType } from "../../domain/notes";
import {
  analyzePeriod,
  validAnalysisPeriod,
  type AnalysisChoice,
  type AnalysisEvent,
  type AnalysisTimeline,
} from "../../domain/overview";
import { noteSnapshot, readCurrentRecord, type NoteSnapshot } from "../notes";
import { today } from "../shell";

export class InvalidPeriodAnalysisError extends Schema.TaggedError<InvalidPeriodAnalysisError>()(
  "InvalidPeriodAnalysisError",
  { reason: Schema.Literals(["period", "scope", "choice"]) },
) {}

const invalid = (reason: InvalidPeriodAnalysisError["reason"]) =>
  new InvalidPeriodAnalysisError({ reason });

type Request = {
  readonly communityId: string;
  readonly start: string;
  readonly end: string;
  readonly choices?: readonly AnalysisChoice[];
};

const unavailable = () => Effect.succeed(undefined);
const readLive = <F extends NoteFields>(
  type: NoteType<F>,
  row: { readonly path: string; readonly id: string },
) =>
  readCurrentRecord(type, row).pipe(
    Effect.catchTags({ NoteNotFoundError: unavailable, NoteUnreadableError: unavailable }),
  );

const indices = Effect.all({
  communities: noteSnapshot(communityType),
  matters: noteSnapshot(matterType),
  sources: noteSnapshot(sourceType),
});

const requireCommunity = (
  snapshot: NoteSnapshot<typeof communityType.fields>,
  communityId: string,
) =>
  Effect.gen(function* () {
    const ref = snapshot.byId.get(communityId);
    if (ref?.kind !== "editable") return yield* Effect.fail(invalid("scope"));
    const live = yield* readLive(communityType, ref);
    if (live === undefined || !selectableIds([live]).includes(communityId))
      return yield* Effect.fail(invalid("scope"));
  });

const knownDay = (day: string | undefined) =>
  day !== undefined && isCalendarDate(day) ? day : undefined;

const identifiable = (line: HistoryLine): line is Extract<HistoryLine, { kind: "entry" }> =>
  line.kind === "entry" &&
  validRetentionEntryId(line.entry.id) &&
  isCalendarDate(line.entry.recorded_on);

const identifiedHistory = (body: string) => {
  const parsed = parseHistory(body);
  const entries = parsed.filter(identifiable);
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const { entry } of entries) {
    if (seen.has(entry.id)) repeated.add(entry.id);
    seen.add(entry.id);
  }
  const unique = entries.filter(({ entry }) => !repeated.has(entry.id));
  const corrected = correctedIds(unique);
  return {
    entries: unique.map(({ entry }) => entry).filter(({ id }) => !corrected.has(id)),
    gaps: parsed.length - unique.length,
  };
};

const historyOf = (row: { readonly path: string; readonly id: string }, communityId: string) =>
  Effect.gen(function* () {
    const current = yield* readLive(matterType, row);
    if (current === undefined) return { gaps: 1 };
    if (current.values.community_id !== communityId) return { gaps: 0 };
    const { entries, gaps } = identifiedHistory(current.body);
    return {
      matter: {
        matterId: current.id,
        matterLabel: current.values.outcome ?? current.path,
        status: current.values.status,
        doneOn: current.values.done_on,
        entries,
      },
      gaps,
    };
  });

type SourceEvidence = {
  readonly value: NonNullable<AnalysisEvent["source"]>;
  readonly matters: ReadonlySet<string>;
};

const readEvidence = (
  snapshot: NoteSnapshot<typeof sourceType.fields>,
  id: string,
  communityId: string,
  liveMatters: ReadonlySet<string>,
) =>
  Effect.gen(function* () {
    const ref = snapshot.byId.get(id);
    if (ref?.kind !== "editable") return undefined;
    const source = yield* readLive(sourceType, ref);
    if (source?.values.community_id !== communityId) return undefined;
    const { matter_ids: matters, subject } = source.values;
    if (
      subject === undefined ||
      matters === undefined ||
      !matters.every((matterId) => liveMatters.has(matterId))
    )
      return undefined;
    return {
      value: { label: subject, path: source.path },
      matters: new Set(matters),
    } satisfies SourceEvidence;
  });

const eventSource = (
  entry: HistoryEntry,
  matterId: string,
  evidence: ReadonlyMap<string, SourceEvidence | undefined>,
): AnalysisEvent["source"] => {
  if (entry.source_id !== undefined) {
    const resolved = evidence.get(entry.source_id);
    return resolved?.matters.has(matterId) === true ? resolved.value : undefined;
  }
  const label = entry.source?.trim();
  return label === undefined || label === "" || label === UNKNOWN_SOURCE ? undefined : { label };
};

const datedEvent = (
  entry: HistoryEntry,
  matterId: string,
  evidence: ReadonlyMap<string, SourceEvidence | undefined>,
): AnalysisTimeline["events"][number] => {
  const source = eventSource(entry, matterId, evidence);
  return {
    id: entry.id,
    text: entry.text,
    kind: entry.kind,
    occurredOn: knownDay(entry.occurred_on),
    ...(source === undefined ? {} : { source }),
    commitment: entry.kind === "new_date" && knownDay(entry.due_on) !== undefined,
    fulfilment:
      entry.kind === "fulfilment" &&
      (entry.status === "done" || Boolean(entry.expected_outcome?.trim())),
  };
};

type StatusEvent = { readonly status: MatterStatus; readonly day: string };
const eventStatus = (entry: HistoryEntry, event: AnalysisTimeline["events"][number]) => {
  if (event.fulfilment && event.source !== undefined) return "done";
  if (entry.kind === "status_change" || entry.kind === "split" || entry.kind === "merge")
    return entry.status;
  return undefined;
};

const latestStatusAt = (
  entries: readonly HistoryEntry[],
  events: readonly AnalysisTimeline["events"][number][],
  cutoff: string,
) => {
  let latest: StatusEvent | undefined;
  for (const [index, entry] of entries.entries()) {
    const event = events[index];
    if (event === undefined) continue;
    const day = event.occurredOn;
    const status = eventStatus(entry, event);
    if (
      status !== undefined &&
      day !== undefined &&
      day <= cutoff &&
      (latest === undefined || latest.day <= day)
    )
      latest = { status, day };
  }
  return latest;
};

const isTerminal = (status: MatterStatus | undefined) => status === "done" || status === "obsolete";
const closureInRange = (day: string | undefined, earliest: string, cutoff: string) =>
  day !== undefined && day >= earliest && day <= cutoff;

const closedAt = (
  latest: StatusEvent | undefined,
  status: MatterStatus | undefined,
  doneOn: string | undefined,
  cutoff: string,
): boolean => {
  if (status === "done" && closureInRange(doneOn, latest?.day ?? "", cutoff)) return true;
  return isTerminal(latest?.status ?? (doneOn === undefined ? status : undefined));
};

/** Recalculates a board-internal view from the live matter histories and scoped source notes. */
export const readPeriodAnalysis = ({ communityId, start, end, choices = [] }: Request) =>
  Effect.gen(function* () {
    if (!validAnalysisPeriod(start, end) || end > (yield* today))
      return yield* Effect.fail(invalid("period"));
    const { communities, matters, sources } = yield* indices;
    const failure = communities.failure ?? matters.failure ?? sources.failure;
    if (failure !== undefined) return yield* Effect.fail(failure);
    yield* requireCommunity(communities, communityId);
    const scoped = matters.notes
      .filter((row) => row.kind === "editable")
      .filter(({ values }) => values.community_id === communityId);
    const histories = yield* Effect.forEach(scoped, (row) => historyOf(row, communityId), {
      concurrency: 4,
    });
    const live = histories.flatMap(({ matter }) => (matter === undefined ? [] : [matter]));
    const liveMatters = new Set(live.map(({ matterId }) => matterId));
    const refs = live.flatMap(({ entries }) =>
      entries.flatMap(({ source_id }) => (source_id === undefined ? [] : [source_id])),
    );
    const evidence = new Map(
      yield* Effect.forEach(
        [...new Set(refs)],
        (id) =>
          Effect.map(
            readEvidence(sources, id, communityId, liveMatters),
            (proof) => [id, proof] as const,
          ),
        { concurrency: 4 },
      ),
    );
    const timelines: AnalysisTimeline[] = live.map(
      ({ matterId, matterLabel, entries, status, doneOn }) => {
        const events = entries.map((entry) => datedEvent(entry, matterId, evidence));
        const latest = latestStatusAt(entries, events, end);
        return {
          matterId,
          matterLabel,
          events,
          closedAtCutoff: closedAt(latest, status, doneOn, end),
        };
      },
    );
    const result = analyzePeriod(timelines, { start, end }, choices);
    if (result === undefined) return yield* Effect.fail(invalid("choice"));
    return { ...result, gaps: histories.reduce((total, { gaps }) => total + gaps, 0) };
  });

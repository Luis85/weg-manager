import { Effect } from "effect";
import { communityType } from "../../domain/communities";
import {
  REACTION_KINDS,
  matterType,
  parseHistory,
  sourceType,
  validRetentionEntryId,
  type HistoryEntry,
} from "../../domain/matters";
import { isCalendarDate, type NoteFields, type NoteType } from "../../domain/notes";
import { quarterlyBounds, validQuarterlyPeriod } from "../../domain/outbox";
import { reviewedSourceText } from "../matters";
import { noteSnapshot, readCurrentNote, type NoteSnapshot } from "../notes";
import { today } from "../shell";
import { indexed, requireLive } from "./live-records";
import { invalidOutput } from "./output-preview";

export type QuarterlyFact = {
  readonly id: string;
  readonly occurredOn: string;
  readonly carryover: boolean;
  readonly text: string;
};

type Event = {
  readonly matterId: string;
  readonly entryId: string;
  readonly sourceId: string;
  readonly kind: HistoryEntry["kind"];
  readonly occurredOn: string;
  readonly carryover: boolean;
};

const currentBody = <F extends NoteFields>(
  type: NoteType<F>,
  row: { readonly path: string; readonly id: string },
) =>
  readCurrentNote(row.path).pipe(
    Effect.map((note) => {
      const current = type.decode(note);
      return current.kind === "editable" && current.id === row.id
        ? { ...current, body: note.body }
        : undefined;
    }),
    Effect.catchTag("NoteNotFoundError", () => Effect.succeed(undefined)),
  );

const factualEvent = (kind: HistoryEntry["kind"]): boolean =>
  kind === "request" || kind === "dispatch" || REACTION_KINDS.some((reaction) => reaction === kind);

const eventOf = (entry: HistoryEntry, matterId: string, start: string, end: string): Event[] => {
  const { id, occurred_on, source_id, kind } = entry;
  if (!factualEvent(kind) || source_id === undefined || !validRetentionEntryId(id)) return [];
  if (occurred_on === undefined || !isCalendarDate(occurred_on) || occurred_on > end) return [];
  return [
    {
      matterId,
      entryId: id,
      sourceId: source_id,
      kind,
      occurredOn: occurred_on,
      carryover: occurred_on < start,
    },
  ];
};

const eventsIn = (
  matter: { readonly id: string; readonly body: string },
  start: string,
  end: string,
) => {
  const entries = parseHistory(matter.body).flatMap((line) =>
    line.kind === "entry" ? [line.entry] : [],
  );
  const disqualified = new Set<string>();
  const seen = new Set<string>();
  for (const { id, corrects } of entries) {
    if (corrects !== undefined) disqualified.add(corrects);
    if (seen.has(id)) disqualified.add(id);
    seen.add(id);
  }
  return entries
    .filter(({ id }) => !disqualified.has(id))
    .flatMap((entry) => eventOf(entry, matter.id, start, end));
};

type SourceEvidence = {
  readonly matters: ReadonlySet<string>;
  readonly paragraphs: readonly string[];
  readonly proof: string;
};

const sourceEvidence = (
  sourceId: string,
  scope: { readonly communityId: string; readonly matters: ReadonlySet<string> },
  sources: NoteSnapshot<typeof sourceType.fields>,
) =>
  Effect.gen(function* () {
    const ref = indexed(sources, sourceId);
    if (ref === undefined) return undefined;
    const source = yield* currentBody(sourceType, ref);
    if (source?.values.community_id !== scope.communityId) return undefined;
    const matters = source.values.matter_ids;
    if (matters === undefined) return undefined;
    if (matters.some((id) => !scope.matters.has(id))) return undefined;
    const reviewed = yield* reviewedSourceText(source);
    if (reviewed?.classification !== "information") return undefined;
    const paragraphs = source.body.replace(/\r\n?/g, "\n").split(/\n[^\S\n]*\n+/);
    return {
      matters: new Set(matters),
      paragraphs,
      proof: reviewed.proof,
    } satisfies SourceEvidence;
  });

const factsFor = (event: Event, source: SourceEvidence | undefined) => {
  if (source?.matters.has(event.matterId) !== true) return [];
  const { matterId, entryId, sourceId, occurredOn, carryover } = event;
  return source.paragraphs.flatMap((paragraph, index) => {
    const text = paragraph.trim();
    if (text === "") return [];
    const id = `${matterId}/${entryId}/${sourceId}/${index}`;
    const fact: QuarterlyFact = { id, occurredOn, carryover, text };
    return [{ fact, kind: event.kind, proof: source.proof }];
  });
};

const reportIndices = Effect.all({
  communities: noteSnapshot(communityType),
  matters: noteSnapshot(matterType),
  sources: noteSnapshot(sourceType),
});

const reportCommunity = (
  communities: NoteSnapshot<typeof communityType.fields>,
  communityId: string,
) =>
  Effect.gen(function* () {
    const community = yield* requireLive(communityType, communities, communityId).pipe(
      Effect.catchTags({
        InvalidMessageBundleError: () => Effect.fail(invalidOutput("scope")),
        NoteNotFoundError: () => Effect.fail(invalidOutput("scope")),
      }),
    );
    const { name, short_code } = community.values;
    if (name === undefined || short_code === undefined)
      return yield* Effect.fail(invalidOutput("scope"));
    return { name, code: short_code };
  });

export const quarterlyBasis = (communityId: string, year: number, quarter: number) =>
  Effect.gen(function* () {
    if (!validQuarterlyPeriod(year, quarter)) return yield* Effect.fail(invalidOutput("selection"));
    const { communities, matters, sources } = yield* reportIndices;
    const failure = communities.failure ?? matters.failure ?? sources.failure;
    if (failure !== undefined) return yield* Effect.fail(failure);
    const community = yield* reportCommunity(communities, communityId);
    const rows = matters.notes
      .filter((row) => row.kind === "editable")
      .filter(({ values }) => values.community_id === communityId);
    const current = yield* Effect.forEach(rows, (row) => currentBody(matterType, row), {
      concurrency: 4,
    });
    const scoped = current
      .filter((matter) => matter !== undefined)
      .filter(({ values }) => values.community_id === communityId);
    const { start, end, period } = quarterlyBounds(year, quarter, yield* today);
    const events = scoped.flatMap((matter) => eventsIn(matter, start, end));
    const scope = { communityId, matters: new Set(scoped.map(({ id }) => id)) };
    const ids = [...new Set(events.map(({ sourceId }) => sourceId))];
    const evidence = yield* Effect.forEach(ids, (id) => sourceEvidence(id, scope, sources), {
      concurrency: 4,
    });
    const byId = new Map(ids.map((id, index) => [id, evidence[index]]));
    const facts = events.flatMap((event) => factsFor(event, byId.get(event.sourceId)));
    const ordered = facts.toSorted(
      ({ fact: a }, { fact: b }) =>
        Number(a.carryover) - Number(b.carryover) ||
        a.occurredOn.localeCompare(b.occurredOn) ||
        a.id.localeCompare(b.id),
    );
    return { ...community, period, facts: ordered };
  });

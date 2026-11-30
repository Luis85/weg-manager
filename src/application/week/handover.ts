import { Clock, Effect, Equal, Result } from "effect";
import { communityType } from "../../domain/communities";
import { matterType } from "../../domain/matters";
import type { Frontmatter, NoteFields, NoteType } from "../../domain/notes";
import {
  confirmedHandover,
  flattenHandoverFocuses,
  handoverDay,
  handoverType,
  validateHandover,
  type HandoverFields,
  type HandoverFocus,
  type HandoverInput,
  type HandoverIssue,
} from "../../domain/week";
import { defineRecords, noteSnapshot, openNote, readCurrentNote, type RecordRow } from "../notes";
import { InvalidHandoverError } from "./errors";

export type Handover = RecordRow<HandoverFields>;

const records = defineRecords({
  type: handoverType,
  title: "title",
  fallbackName: () => "Übergabe",
  log: "handover",
});

export const handoverList = records.list;
export const handoverListChanges = records.changes;

const invalid = (reason: InvalidHandoverError["reason"], issues: readonly HandoverIssue[] = []) =>
  new InvalidHandoverError({ reason, issues });

const liveRecord = <F extends NoteFields>(type: NoteType<F>, id: string) =>
  Effect.gen(function* () {
    const snapshot = yield* noteSnapshot(type);
    if (snapshot.failure !== undefined) return yield* Effect.fail(snapshot.failure);
    const indexed = snapshot.byId.get(id);
    if (indexed?.kind !== "editable") return yield* Effect.fail(invalid("scope"));
    const actual = type.decode(yield* readCurrentNote(indexed.path));
    return actual.kind === "editable" && actual.id === id
      ? actual
      : yield* Effect.fail(invalid("scope"));
  });

const verifyFocus = ({ text, communityId, matterId }: HandoverInput["focuses"][number]) =>
  Effect.gen(function* () {
    const expected = communityId.trim();
    const item = { text: text.trim(), communityId: expected };
    const id = matterId.trim();
    if (id === "") return item;
    const matter = yield* liveRecord(matterType, id);
    const community = matter.values.community_id;
    if (community === undefined || (expected !== "" && community !== expected))
      return yield* Effect.fail(invalid("scope"));
    return { ...item, communityId: community, matterId: id };
  });

const verifyCommunity = (id: string) =>
  Effect.gen(function* () {
    const community = yield* liveRecord(communityType, id);
    if (community.issues.length !== 0) return yield* Effect.fail(invalid("scope"));
  });

/** Append a single handover after explicitly confirming its prepared contents. */
export const confirmHandover = (input: HandoverInput) =>
  Effect.gen(function* () {
    const issues = validateHandover(input);
    if (issues.length > 0) return yield* Effect.fail(invalid("field", issues));
    const focuses = yield* Effect.forEach(input.focuses, verifyFocus);
    const communities = new Set(focuses.map(({ communityId }) => communityId));
    if (communities.size === 0) communities.add(input.communityId.trim());
    yield* Effect.forEach(communities, verifyCommunity, { discard: true });
    const instant = yield* Clock.currentTimeMillis;
    const endedOn = handoverDay(instant);
    const values = handoverType.parse({
      title: endedOn,
      ended_on: endedOn,
      confirmed_at: new Date(instant).toISOString(),
      flow: "week",
      confirmed: true,
      community_ids: [...communities],
      ...flattenHandoverFocuses(focuses),
    });
    if (Result.isFailure(values))
      return yield* Effect.die(new Error("Invalid validated handover."));
    const context = input.context.trim();
    return yield* records.create(values.success, context === "" ? undefined : context + "\n");
  });

export type ScopedHandover = {
  readonly id: string;
  readonly endedOn: string;
  readonly confirmedAt: string;
  readonly communityIds: readonly string[];
  readonly focuses: readonly HandoverFocus[];
  readonly context?: string;
  readonly path?: string;
  readonly contextHidden: boolean;
  readonly incomplete: boolean;
};

const relevant = (row: Handover, communityId: string | undefined): boolean => {
  if (row.frontmatter["confirmed"] !== true) return false;
  if (communityId === undefined) return true;
  const scope = row.frontmatter["community_ids"];
  return scope === communityId || (Array.isArray(scope) && scope.includes(communityId));
};

const eligible = (row: Handover, now: number) => {
  const { id, editable, issues, values } = row;
  if (id === undefined || !editable || issues.some(({ code }) => code !== "reference.missing"))
    return [];
  const confirmed = confirmedHandover(values, now);
  return confirmed === undefined ? [] : [{ id, row, confirmed }];
};

type Candidate = ReturnType<typeof eligible>[number];

const sameMeta = (old: Frontmatter, actual: Frontmatter) =>
  ["id", "schema", ...handoverType.keys].every((key) => Equal.equals(old[key], actual[key]));

const linkedMatter = (id: string, communityId: string) =>
  Effect.flatMap(liveRecord(matterType, id), (matter) =>
    matter.values.community_id === communityId
      ? Effect.succeed(matter)
      : Effect.fail(invalid("scope")),
  );

/** Open a focus through its current scoped identity, never through a cached path. */
export const openHandoverMatter = (focus: HandoverFocus) =>
  Effect.gen(function* () {
    if (focus.matterId === undefined) return yield* Effect.fail(invalid("scope"));
    const actual = yield* linkedMatter(focus.matterId, focus.communityId);
    return yield* openNote(actual.path);
  });

const withCurrentLink = ({ matterId, ...focus }: HandoverFocus) =>
  Effect.gen(function* () {
    if (matterId === undefined) return focus;
    const stillScoped = yield* Effect.isSuccess(linkedMatter(matterId, focus.communityId));
    return stillScoped ? { ...focus, matterId } : focus;
  });

const readScoped = ({ id, row, confirmed }: Candidate, communityId: string | undefined) =>
  Effect.gen(function* () {
    const current = yield* readCurrentNote(row.path);
    if (!sameMeta(row.frontmatter, current.frontmatter))
      return yield* Effect.fail(invalid("stale"));
    const { endedOn, confirmedAt, communityIds } = confirmed;
    const context = current.body.trim();
    if (confirmed.focuses.length === 0 && context === "")
      return yield* Effect.fail(invalid("stale"));
    const contextHidden = communityId !== undefined && communityIds.length > 1;
    const scoped = confirmed.focuses.filter(
      (focus) => communityId === undefined || focus.communityId === communityId,
    );
    const focuses = yield* Effect.forEach(scoped, withCurrentLink);
    const result: Omit<ScopedHandover, "incomplete"> = {
      id,
      endedOn,
      confirmedAt,
      focuses,
      contextHidden,
      communityIds: communityId === undefined ? communityIds : [communityId],
      ...(contextHidden ? {} : { context }),
      ...(communityId === undefined ? { path: current.path } : {}),
    };
    return result;
  });

/** Read the latest confirmed handover relevant to the current community selection. */
export const readLatestHandover = (communityId?: string) =>
  Effect.gen(function* () {
    const list = yield* handoverList;
    if (list.failure !== undefined) return yield* Effect.fail(list.failure);
    const now = yield* Clock.currentTimeMillis;
    const matching = list.records.filter((row) => relevant(row, communityId));
    const candidates = matching
      .flatMap((row) => eligible(row, now))
      .toSorted((a, b) => b.confirmed.instant - a.confirmed.instant || b.id.localeCompare(a.id));
    let incomplete = candidates.length !== matching.length;
    for (const candidate of candidates) {
      const result = yield* Effect.result(readScoped(candidate, communityId));
      if (Result.isSuccess(result)) return { ...result.success, incomplete };
      incomplete = true;
    }
    return incomplete ? yield* Effect.fail(invalid("stale")) : undefined;
  });

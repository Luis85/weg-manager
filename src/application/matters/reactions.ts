import { Effect, Equal, Result } from "effect";
import {
  BOARD_ACTOR,
  REACTION_KINDS,
  canAcceptReactionDate,
  canRecordReaction,
  matterType,
  sourceType,
  validateReaction,
  type HistoryEntry,
  type ReactionInput,
  type ReactionIssue,
  type ReactionKind,
} from "../../domain/matters";
import type { Frontmatter, FrontmatterPatch } from "../../domain/notes";
import { noteSnapshot, NoteStore } from "../notes";
import { today } from "../shell";
import { InvalidReactionError } from "./errors";
import { appendHistoryAt, entryId } from "./history";
import type { Matter } from "./list";
import type { Source } from "./sources";

const invalid = (reason: InvalidReactionError["reason"], issues: readonly ReactionIssue[] = []) =>
  new InvalidReactionError({ reason, issues });

const matterReference = (matter: Matter, kind: ReactionKind) => {
  const communityId = matter.values.community_id;
  if (!matter.editable || matter.id === undefined || communityId === undefined) return undefined;
  if (!canRecordReaction(matter.values)) return undefined;
  if (kind === "new_date" && !canAcceptReactionDate(matter.values)) return undefined;
  if (kind === "fulfilment" && matter.values.outcome === undefined) return undefined;
  return { id: matter.id, communityId };
};

const liveSource = (id: string) =>
  Effect.gen(function* () {
    const snapshot = yield* noteSnapshot(sourceType);
    if (snapshot.failure !== undefined) return yield* Effect.fail(snapshot.failure);
    const source = snapshot.byId.get(id);
    if (source?.kind !== "editable") return yield* Effect.fail(invalid("scope"));
    const actual = yield* NoteStore.use((store) =>
      store.update(source.path, () => Result.succeed({})),
    );
    const decoded = sourceType.decode(actual);
    if (decoded.kind !== "editable" || decoded.id !== id)
      return yield* Effect.fail(invalid("scope"));
    return decoded;
  });

const sameFields = (keys: readonly string[], expected: Frontmatter, current: Frontmatter) =>
  keys.every((key) => Equal.equals(current[key], expected[key]));

type MatterReference = { readonly id: string; readonly communityId: string };

const linkedOrigin = (values: Source["values"], matter: MatterReference): string | undefined =>
  values.community_id === matter.communityId && values.matter_ids?.includes(matter.id)
    ? values.origin
    : undefined;

export type ReactionSourceProof = {
  readonly source: Source;
  readonly body: string;
};

/** Keep the selected evidence in memory until the recording command checks it. */
export const readReactionSourceProof = (source: Source) =>
  NoteStore.use((store) =>
    Effect.map(store.readBody(source.path), (body): ReactionSourceProof => ({ source, body })),
  );

const originOf = (
  input: ReactionInput,
  matter: MatterReference,
  proof: ReactionSourceProof | undefined,
) =>
  Effect.gen(function* () {
    const id = input.sourceId.trim();
    if (id === "") return input.sourceOrigin.trim();
    if (proof?.source.id !== id || !proof.source.editable)
      return yield* Effect.fail(invalid("scope"));
    const decoded = yield* liveSource(id);
    const origin = linkedOrigin(decoded.values, matter);
    if (origin === undefined) return yield* Effect.fail(invalid("scope"));
    const body = yield* NoteStore.use((store) => store.readBody(decoded.path));
    if (
      body !== proof.body ||
      !sameFields(sourceType.keys, proof.source.frontmatter, decoded.frontmatter)
    )
      return yield* Effect.fail(invalid("stale"));
    return origin;
  });

const optionalText = (value: string): string | undefined => value.trim() || undefined;

const detailsOf = (kind: ReactionKind, input: ReactionInput, matter: Matter) => {
  switch (kind) {
    case "new_date":
      return { previous: matter.values.due_on ?? "none", due_on: input.dueOn.trim() };
    case "partial":
      return { remaining: input.remaining };
    case "fulfilment":
      return { expected_outcome: matter.values.outcome };
    case "acknowledgement":
    case "reply":
      return {};
  }
};

const editFor = (input: ReactionInput, day: string, source: string): FrontmatterPatch => {
  if (input.kind === "new_date") {
    return {
      set: {
        due_on: input.dueOn.trim(),
        due_kind: "promise",
        due_checked: "confirmed",
        due_source: source,
        reply_date_accepted_on: day,
      },
    };
  }
  return input.kind === "fulfilment"
    ? { set: { status: "done", done_on: input.occurredOn.trim() } }
    : {};
};

const REVIEWED_FIELDS = [
  "id",
  "schema",
  "community_id",
  "kind",
  "responsible_id",
  "status",
  "outcome",
  "due_on",
  "due_kind",
  "due_checked",
  "due_source",
  "reply_date_accepted_on",
  "done_on",
  "split_into_ids",
  "merged_into_id",
] as const;

/** Append a classified incoming reaction and its deliberate consequences in one matter update. */
export const recordReaction = (
  matter: Matter,
  input: ReactionInput,
  source?: ReactionSourceProof,
) =>
  Effect.gen(function* () {
    const day = yield* today;
    const kind = REACTION_KINDS.find((value) => value === input.kind);
    const issues = validateReaction(input, day);
    if (kind === undefined || issues.length > 0)
      return yield* Effect.fail(invalid("field", issues));
    const target = matterReference(matter, kind);
    if (target === undefined) return yield* Effect.fail(invalid("scope"));
    const snapshot = yield* noteSnapshot(matterType);
    if (snapshot.failure !== undefined) return yield* Effect.fail(snapshot.failure);
    const current = snapshot.byId.get(target.id);
    if (current?.kind !== "editable") return yield* Effect.fail(invalid("scope"));
    const origin = yield* originOf(input, target, source);
    const sourceId = optionalText(input.sourceId);
    const entry: HistoryEntry = {
      id: yield* entryId,
      kind,
      actor: BOARD_ACTOR,
      recorded_on: day,
      occurred_on: optionalText(input.occurredOn),
      text: input.text,
      ...(sourceId === undefined ? { source: origin } : { source_id: sourceId }),
      ...detailsOf(kind, input, matter),
    };
    const patch = editFor(input, day, origin);
    return yield* appendHistoryAt(current.path, entry, (raw) =>
      sameFields(REVIEWED_FIELDS, matter.frontmatter, raw)
        ? Result.succeed(patch)
        : Result.fail(invalid("stale")),
    );
  });

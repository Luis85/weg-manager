import { Effect, Result } from "effect";
import { parseSchemaMarker, type Frontmatter } from "../../domain/notes";
import { NoteStore, type Note } from "../notes";
import { DecisionCardAssociationError, InvalidDecisionFollowUpError } from "./errors";

const keyFor = (frontmatter: Frontmatter): string | undefined => {
  const schema = parseSchemaMarker(frontmatter["schema"]);
  const { decision_card_id, decision_choice, decision_confirmed_at, decision_revision } =
    frontmatter;

  if (schema.kind !== "record" || typeof decision_card_id !== "string") return undefined;
  const base = [
    schema.type,
    decision_card_id,
    decision_confirmed_at,
    decision_choice,
    decision_revision ?? 0,
  ];
  if (schema.type === "todo") return JSON.stringify(base);

  const recipients = frontmatter["recipient_ids"];
  return schema.type === "message-draft" && Array.isArray(recipients) && recipients.length === 1
    ? JSON.stringify([...base, recipients[0]])
    : undefined;
};

const duplicate = () => new InvalidDecisionFollowUpError({ reason: "duplicate" });

const findFollowUp = (key: string, except?: string) =>
  NoteStore.use((store) =>
    Effect.flatMap(store.list, (notes) => {
      const matches = notes.filter(
        (note) => note.path !== except && keyFor(note.frontmatter) === key,
      );
      return matches.length > 1 ? Effect.fail(duplicate()) : Effect.succeed(matches[0]);
    }),
  );

const readFollowUp = (candidate: Note, key: string, community: unknown) =>
  Effect.gen(function* () {
    if (candidate.frontmatter["community_id"] !== community) {
      return yield* Effect.fail(new DecisionCardAssociationError());
    }
    const store = yield* NoteStore;
    return yield* Effect.catchTag(
      store.update<DecisionCardAssociationError | InvalidDecisionFollowUpError>(
        candidate.path,
        (actual) => {
          if (actual["community_id"] !== community)
            return Result.fail(new DecisionCardAssociationError());
          return keyFor(actual) === key ? Result.succeed({}) : Result.fail(duplicate());
        },
      ),
      "NoteNotFoundError",
      () => Effect.succeed(undefined),
    );
  });

const recoverFollowUp = (
  key: string,
  community: unknown,
  pending: Map<string, Note>,
  gone: Note,
  cached: Note | undefined,
) =>
  Effect.gen(function* () {
    pending.delete(key);
    const moved = yield* findFollowUp(key, gone.path);
    const recovered = moved ?? (cached?.path === gone.path ? undefined : cached);
    if (recovered === undefined) return undefined;
    const actual = yield* readFollowUp(recovered, key, community);
    if (actual !== undefined) pending.set(key, actual);
    return actual;
  });

const existingFollowUp = (key: string, community: unknown, pending: Map<string, Note>) =>
  Effect.gen(function* () {
    const listed = yield* findFollowUp(key);
    const cached = pending.get(key);
    const candidate = listed ?? cached;
    if (candidate === undefined) return undefined;
    const actual = yield* readFollowUp(candidate, key, community);
    if (actual !== undefined) {
      if (listed !== undefined) pending.delete(key);
      return actual;
    }
    return yield* recoverFollowUp(key, community, pending, candidate, cached);
  });

/** One write per stable origin, even before the vault cache can see an earlier creation. */
export const ensureFollowUpNote = <E, R>(
  frontmatter: Frontmatter,
  pending: Map<string, Note>,
  create: Effect.Effect<Note, E, R>,
) =>
  Effect.gen(function* () {
    const key = keyFor(frontmatter);
    if (key === undefined) return yield* Effect.die(new Error("Follow-up origin is incomplete."));
    const prior = yield* existingFollowUp(key, frontmatter["community_id"], pending);
    if (prior !== undefined) return prior;
    return yield* Effect.uninterruptible(
      Effect.tap(create, (note) => Effect.sync(() => pending.set(key, note))),
    );
  });

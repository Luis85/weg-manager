import { Context, Effect, Equal, Layer, Result, Semaphore } from "effect";
import { contactType } from "../../domain/contacts";
import { matterType } from "../../domain/matters";
import { parseSchemaMarker, type RecordValues } from "../../domain/notes";
import {
  escalationAssignmentType,
  isActiveManagerPromise,
  isEscalationReceipt,
  isManagementContact,
  validateEscalationAssignment,
  type EscalationAssignmentInput,
  type EscalationAssignmentIssue,
} from "../../domain/outbox";
import type { Matter } from "../matters";
import { defineRecords, noteSnapshot, NoteStore, type Note, type RecordRow } from "../notes";
import { today } from "../shell";
import { requireShownDispatch, type Dispatch } from "./dispatch-records";
import { InvalidEscalationAssignmentError } from "./errors";
import { readLiveRecord, requireLive } from "./live-records";

type AssignmentFields = typeof escalationAssignmentType.fields;
type AssignmentValues = RecordValues<AssignmentFields>;
export type EscalationAssignment = RecordRow<AssignmentFields>;

const records = defineRecords({
  type: escalationAssignmentType,
  title: "title",
  fallbackName: (values) => values.matter_id,
  log: "escalation-assignment",
});

export const escalationAssignmentList = records.list;
export const escalationAssignmentListChanges = records.changes;

class EscalationWrites extends Context.Service<
  EscalationWrites,
  { readonly lock: Semaphore.Semaphore; readonly pending: Map<string, Note> }
>()("weg-manager/application/EscalationWrites") {}

export const escalationWritesLayer = Layer.effect(
  EscalationWrites,
  Effect.map(Semaphore.make(1), (lock) => ({ lock, pending: new Map() })),
);

const invalid = (
  reason: InvalidEscalationAssignmentError["reason"],
  issues: readonly EscalationAssignmentIssue[] = [],
) => new InvalidEscalationAssignmentError({ reason, issues });

const currentMatter = (shown: Matter) =>
  Effect.gen(function* () {
    if (!shown.editable || shown.id === undefined) return yield* Effect.fail(invalid("scope"));
    const index = yield* noteSnapshot(matterType);
    const note = yield* requireLive(matterType, index, shown.id).pipe(
      Effect.catchTag("InvalidMessageBundleError", () => Effect.fail(invalid("scope"))),
    );
    if (!Equal.equals(note.values, shown.values)) return yield* Effect.fail(invalid("stale"));
    if (!isActiveManagerPromise(note.values)) return yield* Effect.fail(invalid("scope"));
    return note;
  });

const checkManager = (communityId: string, responsibleId: string) =>
  Effect.gen(function* () {
    const index = yield* noteSnapshot(contactType);
    const contact = yield* requireLive(contactType, index, responsibleId).pipe(
      Effect.catchTag("InvalidMessageBundleError", () => Effect.fail(invalid("scope"))),
    );
    if (contact.issues.length > 0 || !isManagementContact(contact.values, communityId)) {
      return yield* Effect.fail(invalid("scope"));
    }
  });

const checkedValues = (matter: Matter, dispatch: Dispatch, input: EscalationAssignmentInput) =>
  Effect.gen(function* () {
    const current = yield* currentMatter(matter);
    const { community_id, responsible_id, outcome } = current.values;
    const { note } = yield* requireShownDispatch(dispatch).pipe(
      Effect.catchTag("InvalidDispatchError", (error) =>
        Effect.fail(invalid(error.reason === "stale" ? "stale" : "scope")),
      ),
    );
    const day = yield* today;
    const sentOn = note.values.sent_on;
    if (
      community_id === undefined ||
      responsible_id === undefined ||
      sentOn === undefined ||
      !isEscalationReceipt(note.values, current.id, current.values, day)
    ) {
      return yield* Effect.fail(invalid("scope"));
    }
    yield* checkManager(community_id, responsible_id);
    const issues = validateEscalationAssignment(input, sentOn);
    if (issues.length > 0) return yield* Effect.fail(invalid("field", issues));
    const values = escalationAssignmentType.parse({
      title: outcome ?? matter.fileName,
      community_id,
      matter_id: current.id,
      dispatch_id: note.id,
      stage: input.stage,
      response_due_on: input.responseDueOn.trim() || undefined,
    });
    if (Result.isFailure(values)) return yield* Effect.fail(invalid("scope"));
    return values.success;
  });

type Pair = Pick<AssignmentValues, "matter_id" | "dispatch_id">;

const belongsTo = (note: Note, pair: Pair): boolean => {
  const marker = parseSchemaMarker(note.frontmatter["schema"]);
  return (
    marker.kind === "record" &&
    marker.type === escalationAssignmentType.type &&
    note.frontmatter["matter_id"] === pair.matter_id &&
    note.frontmatter["dispatch_id"] === pair.dispatch_id
  );
};

const keyOf = (pair: Pair): string => pair.matter_id + "/" + pair.dispatch_id;

const pendingAt = (previous: Note, indexed: Note | undefined, pair: Pair) =>
  Effect.gen(function* () {
    if (previous.path === indexed?.path) return indexed;
    const store = yield* NoteStore;
    const current = yield* store
      .update(previous.path, () => Result.succeed({}))
      .pipe(Effect.catchTag("NoteNotFoundError", () => Effect.succeed(undefined)));
    if (current === undefined || !belongsTo(current, pair)) {
      if (indexed === undefined) return yield* Effect.fail(invalid("stale"));
      return indexed;
    }
    if (indexed !== undefined) return yield* Effect.fail(invalid("duplicate"));
    return current;
  });

const readAssignment = (location: Note, listed: readonly Note[], pair: Pair) =>
  Effect.gen(function* () {
    const id = location.frontmatter["id"];
    if (typeof id !== "string") return yield* Effect.fail(invalid("stale"));
    if (listed.some((note) => note.path !== location.path && note.frontmatter["id"] === id)) {
      return yield* Effect.fail(invalid("duplicate"));
    }
    const actual = yield* readLiveRecord(escalationAssignmentType, {
      path: location.path,
      id,
    }).pipe(Effect.catchTag("InvalidMessageBundleError", () => Effect.fail(invalid("stale"))));
    if (!belongsTo(actual, pair) || actual.issues.length > 0) {
      return yield* Effect.fail(invalid("stale"));
    }
    return actual;
  });

const findAssignment = (pair: Pair, pending: Map<string, Note>) =>
  Effect.gen(function* () {
    const store = yield* NoteStore;
    const listed = yield* store.list;
    const atPair = listed.filter((note) => belongsTo(note, pair));
    if (atPair.length > 1) return yield* Effect.fail(invalid("duplicate"));
    const key = keyOf(pair);
    const previous = pending.get(key);
    const location =
      previous === undefined ? atPair[0] : yield* pendingAt(previous, atPair[0], pair);
    if (location === undefined) return undefined;
    const actual = yield* readAssignment(location, listed, pair);
    if (location.path === atPair[0]?.path) pending.delete(key);
    return actual;
  });

type StoredAssignment = NonNullable<Effect.Success<ReturnType<typeof findAssignment>>>;

const responsePatch = (values: AssignmentValues) =>
  values.response_due_on === undefined
    ? { set: { stage: values.stage }, remove: ["response_due_on"] }
    : { set: { stage: values.stage, response_due_on: values.response_due_on } };

const replaceAssignment = (
  existing: StoredAssignment,
  values: AssignmentValues,
  shown?: EscalationAssignment,
) =>
  Effect.gen(function* () {
    if (existing.values.community_id !== values.community_id) {
      return yield* Effect.fail(invalid("scope"));
    }
    if (
      shown !== undefined &&
      (shown.id !== existing.id || !Equal.equals(shown.values, existing.values))
    ) {
      return yield* Effect.fail(invalid("stale"));
    }
    if (
      existing.values.stage === values.stage &&
      existing.values.response_due_on === values.response_due_on
    ) {
      return { path: existing.path, frontmatter: existing.frontmatter };
    }
    if (shown === undefined) return yield* Effect.fail(invalid("duplicate"));
    const store = yield* NoteStore;
    return yield* store.update(existing.path, (frontmatter) => {
      const actual = escalationAssignmentType.decode({ path: existing.path, frontmatter });
      return actual.kind === "editable" &&
        actual.id === existing.id &&
        actual.issues.length === 0 &&
        Equal.equals(actual.values, existing.values)
        ? Result.succeed(responsePatch(values))
        : Result.fail(invalid("stale"));
    });
  });

/** Creates one explicit classification for a pair or edits the previously shown revision. */
export const assignEscalationStep = (
  matter: Matter,
  dispatch: Dispatch,
  input: EscalationAssignmentInput,
  shown?: EscalationAssignment,
) =>
  EscalationWrites.use(({ lock, pending }) =>
    lock.withPermit(
      Effect.gen(function* () {
        const values = yield* checkedValues(matter, dispatch, input);
        const existing = yield* findAssignment(values, pending);
        if (existing === undefined && shown !== undefined) {
          return yield* Effect.fail(invalid("stale"));
        }
        return yield* Effect.uninterruptible(
          Effect.gen(function* () {
            const saved = yield* existing === undefined
              ? records.create(values)
              : replaceAssignment(existing, values, shown);
            pending.set(keyOf(values), saved);
            return saved;
          }),
        );
      }),
    ),
  );

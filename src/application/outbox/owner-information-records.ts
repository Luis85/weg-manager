import { Context, Effect, Layer, Result, Semaphore } from "effect";
import type { EditableRecord, Frontmatter } from "../../domain/notes";
import {
  ownerInformationContent,
  ownerInformationRevision,
  ownerInformationType,
  type OwnerInformationFields,
  type OwnerInformationIssue,
} from "../../domain/outbox";
import { defineRecords, noteSnapshot, type FrontmatterChange, type RecordRow } from "../notes";
import { InvalidOwnerInformationError } from "./errors";
import { readLiveRecord } from "./live-records";

export type OwnerInformation = RecordRow<OwnerInformationFields>;
export type SavedOwnerInformation = EditableRecord<OwnerInformationFields>;

export const authoredOwnerIssues = <Issue extends { readonly key: string }>(
  issues: readonly Issue[],
) => issues.filter(({ key }) => key !== "review_de" && key !== "review_en");

export const ownerRecords = defineRecords({
  type: ownerInformationType,
  title: "title",
  fallbackName: (values) => values.community_id,
  log: "owner-information",
});

export const ownerInformationList = ownerRecords.list;
export const ownerInformationListChanges = ownerRecords.changes;

class OwnerInformationWrites extends Context.Service<OwnerInformationWrites, Semaphore.Semaphore>()(
  "weg-manager/application/OwnerInformationWrites",
) {}

export const ownerInformationWritesLayer = Layer.effect(OwnerInformationWrites, Semaphore.make(1));

export const withOwnerInformationWrite = <A, E, R>(work: Effect.Effect<A, E, R>) =>
  OwnerInformationWrites.use((lock) => lock.withPermit(work));

export const invalidOwnerInformation = (
  reason: InvalidOwnerInformationError["reason"],
  issues: readonly OwnerInformationIssue[] = [],
) => new InvalidOwnerInformationError({ reason, issues });

export const ownerReference = (shown: OwnerInformation) =>
  Effect.gen(function* () {
    if (!shown.editable || shown.id === undefined) {
      return yield* Effect.fail(invalidOwnerInformation("scope"));
    }
    const snapshot = yield* noteSnapshot(ownerInformationType);
    if (snapshot.failure !== undefined) return yield* Effect.fail(snapshot.failure);
    const indexed = snapshot.byId.get(shown.id);
    if (indexed?.kind === "read-only") return yield* Effect.fail(invalidOwnerInformation("scope"));
    return { id: shown.id, path: indexed?.path ?? shown.path };
  });

export const readSavedOwnerInformation = (shown: OwnerInformation) =>
  Effect.gen(function* () {
    const ref = yield* ownerReference(shown);
    const actual = yield* readLiveRecord(ownerInformationType, ref).pipe(
      Effect.catchTag("InvalidMessageBundleError", () =>
        Effect.fail(invalidOwnerInformation("scope")),
      ),
    );
    if (actual.values.community_id !== shown.values.community_id) {
      return yield* Effect.fail(invalidOwnerInformation("scope"));
    }
    return actual;
  });

type OwnerReference = { readonly id: string; readonly path: string };

/** Guard the whole reviewed revision inside the write, without treating a separate review as an edit. */
export const guardOwnerInformation =
  <E>(
    ref: OwnerReference,
    expected: string,
    change: (note: SavedOwnerInformation, raw: Frontmatter) => ReturnType<FrontmatterChange<E>>,
  ): FrontmatterChange<E | InvalidOwnerInformationError> =>
  (current) => {
    const note = ownerInformationType.decode({ path: ref.path, frontmatter: current });
    if (note.kind !== "editable" || note.id !== ref.id) {
      return Result.fail(invalidOwnerInformation("stale"));
    }
    const actual = ownerInformationRevision(note.id, ownerInformationContent(note.values));
    return actual === expected
      ? change(note, current)
      : Result.fail(invalidOwnerInformation("stale"));
  };

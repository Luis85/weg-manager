import { Effect, Equal, Result, SubscriptionRef } from "effect";
import { communityType, communityValues, setupCommunityFileName } from "../../domain/communities";
import { NoteStore, newRecordFrontmatter } from "../notes";
import { SetupReviewChangedError } from "./errors";
import { selectCommunity } from "./selection";
import { reviewSetup } from "./setup-review";
import {
  CommunitySetup,
  type SavedSetupRow,
  type SetupCreated,
  type SetupReview,
  type SetupRow,
} from "./setup-state";
import { communityList } from "./use-cases";

const changed = () => Effect.fail(new SetupReviewChangedError());

const sameRecordedRows = (rows: readonly SetupRow[], completed: readonly SavedSetupRow[]) =>
  completed.every((saved) =>
    rows.some(
      (row) =>
        row.key === saved.key &&
        Equal.equals(communityValues(row.input), communityValues(saved.input)),
    ),
  );

const verifyReview = (review: SetupReview, completed: readonly SavedSetupRow[]) =>
  Effect.gen(function* () {
    const list = yield* communityList;
    if (!list.ready || list.failure !== undefined) return yield* changed();
    const keys = new Set(review.rows.map(({ key }) => key));
    if (keys.size === 0 || keys.size !== review.rows.length) return yield* changed();
    if (!sameRecordedRows(review.rows, completed)) return yield* changed();
    const current = yield* reviewSetup(review.rows);
    if (current.fingerprint !== review.fingerprint || current.issues.length > 0) {
      return yield* changed();
    }
    return current;
  });

const createAt = ({ key, input }: SetupRow, folder: string) =>
  Effect.gen(function* () {
    const parsed = communityType.parse(communityValues(input));
    if (Result.isFailure(parsed)) return yield* changed();
    const frontmatter = yield* newRecordFrontmatter(communityType, parsed.success);
    const note = yield* NoteStore.use((store) =>
      store.create({ folder, name: setupCommunityFileName(input), exactName: true, frontmatter }),
    );
    const id = note.frontmatter["id"];
    if (typeof id !== "string") {
      return yield* Effect.die(new Error("A created setup community has no identifier."));
    }
    return { key, id, name: parsed.success.name, path: note.path, input } satisfies SavedSetupRow;
  });

const pendingRows = (rows: readonly SetupRow[], completed: readonly SetupCreated[]) => {
  const keys = new Set(completed.map(({ key }) => key));
  return rows.filter(({ key }) => !keys.has(key));
};

const writeRemaining = (
  review: SetupReview,
  created: SubscriptionRef.SubscriptionRef<readonly SavedSetupRow[]>,
  completed: readonly SavedSetupRow[],
) =>
  Effect.gen(function* () {
    for (const [index, row] of pendingRows(review.rows, completed).entries()) {
      if (index > 0) {
        const latest = yield* reviewSetup(review.rows);
        if (latest.issues.length > 0 || latest.folder !== review.folder) return yield* changed();
      }
      yield* Effect.uninterruptible(
        Effect.flatMap(createAt(row, review.folder), (written) =>
          SubscriptionRef.update(created, (rows) => [...rows, written]),
        ),
      );
    }
    const saved = yield* SubscriptionRef.get(created);
    const first = saved[0];
    if (first === undefined) return yield* changed();
    yield* reviewSetup(review.rows);
    yield* selectCommunity(first.id);
    return saved;
  });

/** Revalidates the accepted review and checkpoints every completed note, one at a time. */
export const confirmSetup = (review: SetupReview) =>
  CommunitySetup.use(({ created, lock }) =>
    lock.withPermit(
      Effect.gen(function* () {
        const completed = yield* SubscriptionRef.get(created);
        const accepted = yield* verifyReview(review, completed);
        return yield* writeRemaining(accepted, created, completed);
      }),
    ),
  );

import { Effect, Result } from "effect";
import type { NoteFields, NoteType } from "../../domain/notes";
import { NoteStore, type NoteSnapshot } from "../notes";
import { InvalidMessageBundleError } from "./errors";

export const invalidBundle = (reason: InvalidMessageBundleError["reason"]) =>
  new InvalidMessageBundleError({ reason });

export const indexed = <F extends NoteFields>(snapshot: NoteSnapshot<F>, id: string) => {
  const found = snapshot.byId.get(id);
  return found?.kind === "editable" ? found : undefined;
};

/** The no-op update reads the actual vault text, which can be newer than the index. */
export const readLiveRecord = <F extends NoteFields>(
  type: NoteType<F>,
  ref: { readonly id: string; readonly path: string },
) =>
  Effect.gen(function* () {
    const store = yield* NoteStore;
    const actual = yield* store.update(ref.path, () => Result.succeed({}));
    const decoded = type.decode(actual);
    return decoded.kind === "editable" && decoded.id === ref.id
      ? decoded
      : yield* Effect.fail(invalidBundle("scope"));
  });

export const requireLive = <F extends NoteFields>(
  type: NoteType<F>,
  snapshot: NoteSnapshot<F>,
  id: string,
) =>
  Effect.gen(function* () {
    if (snapshot.failure !== undefined) return yield* Effect.fail(snapshot.failure);
    const ref = indexed(snapshot, id);
    if (ref === undefined) return yield* Effect.fail(invalidBundle("scope"));
    return yield* readLiveRecord(type, ref);
  });

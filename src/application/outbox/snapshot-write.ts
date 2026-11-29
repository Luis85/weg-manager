import { Effect } from "effect";
import {
  recordFileName,
  type NoteFields,
  type NoteType,
  type RecordValues,
} from "../../domain/notes";
import { NoteStore, recordFolder, type Note } from "../notes";
import { SettingsService } from "../shell";

type SnapshotWrite<F extends NoteFields> = {
  readonly type: NoteType<F>;
  readonly id: string;
  readonly title: string;
  readonly values: RecordValues<F>;
  readonly pending: Map<string, Note>;
  readonly body?: string;
};

/** A reviewed operation keeps its note ID across retries and remembers it until indexing. */
export const appendOutboxSnapshot = <F extends NoteFields>({
  type,
  id,
  title,
  values,
  pending,
  body,
}: SnapshotWrite<F>) =>
  Effect.gen(function* () {
    const { rootFolder } = yield* (yield* SettingsService).current;
    const store = yield* NoteStore;
    const creation = store.create({
      folder: recordFolder(rootFolder, type),
      name: recordFileName(title, id),
      frontmatter: type.newFrontmatter(id, values),
      ...(body === undefined ? {} : { body }),
    });
    return yield* Effect.uninterruptible(
      Effect.tap(creation, (note) => Effect.sync(() => pending.set(id, note))),
    );
  });

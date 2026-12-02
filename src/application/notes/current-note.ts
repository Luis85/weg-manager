import { Effect, Result } from "effect";
import type { NoteFields, NoteType } from "../../domain/notes";
import { NoteStore } from "./ports";

/** Read metadata and body from the same live Markdown snapshot, leaving its bytes untouched. */
export const readCurrentNote = (path: string) =>
  Effect.gen(function* () {
    const captured: { body?: string } = {};
    const note = yield* NoteStore.use((store) =>
      store.update(path, (_frontmatter, body) => {
        if (body !== undefined) captured.body = body;
        return Result.succeed({});
      }),
    );
    if (captured.body === undefined)
      return yield* Effect.die(new Error("NoteStore omitted the current body."));
    return { ...note, body: captured.body };
  });

/** Recheck an indexed identity against a live, editable record and retain its original body. */
export const readCurrentRecord = <F extends NoteFields>(
  type: NoteType<F>,
  ref: { readonly path: string; readonly id: string },
) =>
  Effect.map(readCurrentNote(ref.path), (note) => {
    const record = type.decode(note);
    return record.kind === "editable" && record.id === ref.id
      ? { ...record, body: note.body }
      : undefined;
  });

/** A missing or unreadable linked record cannot provide live evidence. */
export const readOptionalRecord = <F extends NoteFields>(
  type: NoteType<F>,
  ref: { readonly id: string; readonly path: string },
) =>
  Effect.catchTag(readCurrentRecord(type, ref), ["NoteNotFoundError", "NoteUnreadableError"], () =>
    Effect.succeed(undefined),
  );

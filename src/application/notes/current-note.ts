import { Effect, Result } from "effect";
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

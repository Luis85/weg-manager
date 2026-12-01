import { assert, describe, it } from "@effect/vitest";
import { Deferred, Effect, Exit, Fiber } from "effect";
import {
  decideOriginalRemoval,
  previewOriginalRemoval,
  sourceList,
} from "../../../../src/application/matters";
import { NoteStore, VaultFiles } from "../../../../src/application/notes";
import { createMessageBundle, previewMessageBundle } from "../../../../src/application/outbox";
import { ready } from "../../../support/matters/fixture";
import { fixture, RELATED, request, SOURCE_PATH } from "./message-bundle-fixture";

describe("serializing attachment writes with controlled removal (PBI-27)", () => {
  it.effect("rechecks a queued removal once an in-flight bundle has saved its attachment", () => {
    const { layer } = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const source = (yield* sourceList).records.find(({ path }) => path === SOURCE_PATH);
      assert.isDefined(source);
      const message = yield* previewMessageBundle(request);
      const removal = yield* previewOriginalRemoval(source, RELATED);
      const waiting = yield* Deferred.make<void>();
      const proceed = yield* Deferred.make<void>();
      const store = yield* NoteStore;
      const observedStore = NoteStore.of({
        ...store,
        create: (note) =>
          Effect.andThen(Deferred.succeed(waiting, undefined), Deferred.await(proceed)).pipe(
            Effect.andThen(store.create(note)),
          ),
      });
      const writer = yield* Effect.forkChild(
        createMessageBundle(message, [RELATED]).pipe(
          Effect.provideService(NoteStore, observedStore),
        ),
      );
      yield* Deferred.await(waiting);
      const remover = yield* Effect.forkChild(
        decideOriginalRemoval(removal, {
          decision: "remove",
          reason: "unnecessary",
          confirmed: true,
        }),
      );
      const beforeWrite = yield* Effect.raceFirst(
        Effect.as(Fiber.await(remover), "finished" as const),
        Effect.promise(
          () => new Promise<"waiting">((resolve) => setTimeout(() => resolve("waiting"), 250)),
        ),
      );
      yield* Deferred.succeed(proceed, undefined);
      const saved = yield* Fiber.join(writer);
      assert.strictEqual(beforeWrite, "waiting");
      assert.isTrue(Exit.isFailure(yield* Fiber.await(remover)));
      assert.deepEqual(saved.frontmatter["attachment_paths"], [RELATED]);
      assert.isTrue(yield* VaultFiles.use((files) => files.exists(RELATED)));
    }).pipe(Effect.provide(layer));
  });
});

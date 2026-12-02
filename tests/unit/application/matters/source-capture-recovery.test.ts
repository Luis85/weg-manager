import { assert, describe, it } from "@effect/vitest";
import { Deferred, Effect, Fiber } from "effect";
import {
  endSourceCapture,
  resumeSourceCapture,
  sourceCapture,
  startSourceCapture,
  type Capture,
} from "../../../../src/application/matters";
import {
  LocalFileRemoveError,
  LocalFiles,
  NoteStore,
  NoteWriteError,
  VaultFiles,
} from "../../../../src/application/notes";
import { newNoteText } from "../../../../src/domain/notes";
import {
  AW,
  FOLDER,
  matterId,
  matterNote,
  mattersFixture,
  ready,
} from "../../../support/matters/fixture";

const MATTER = matterId(5);
const SUBJECT = "Probe";
const NOTE = "WEG Manager/Quellen/Probe.md";
const PDF = "WEG Manager/Quellen/AW/2026-11-20 Mail Probe.pdf";
const PNG = "WEG Manager/Quellen/AW/2026-11-20 Mail Probe.png";
const capture = (move = false): Capture => ({
  input: {
    subject: SUBJECT,
    kind: "mail",
    community_id: AW,
    matter_ids: [MATTER],
    received_on: "2026-11-20",
    origin: "Testpostfach",
    message_ref: "",
    link: "",
    files: [],
  },
  text: "Erste Zeile\r\nZweite Zeile.",
  files: [
    { name: "test.pdf", bytes: Uint8Array.of(1), handle: "/outside/test.pdf" },
    { name: "test.png", bytes: Uint8Array.of(2), handle: "/outside/test.png" },
  ],
  move,
});

const fixtureForMatter = () => {
  const fixture = mattersFixture();
  fixture.memory.seed(`${FOLDER}/A.md`, matterNote(5), "");
  return fixture;
};

const writeFailed = () => new NoteWriteError({ cause: new Error("test write refused") });

const heldWrite = (vault: VaultFiles["Service"]) =>
  Effect.gen(function* () {
    const entered = yield* Deferred.make<void>();
    const release = yield* Deferred.make<void>();
    const service = {
      ...vault,
      write: (...args: Parameters<VaultFiles["Service"]["write"]>) =>
        Effect.andThen(
          Deferred.succeed(entered, undefined),
          Effect.andThen(Deferred.await(release), vault.write(...args)),
        ),
    };
    return { entered, release, service };
  });

describe("resuming a submitted source capture (PBI-31)", () => {
  it.effect("rejects missing recovery and submissions outside the current matter", () => {
    const fixture = fixtureForMatter();
    return Effect.gen(function* () {
      yield* ready;
      const request = capture();
      const absent = matterId(6);
      assert.propertyVal(yield* Effect.flip(resumeSourceCapture(MATTER)), "reason", "missing");
      assert.propertyVal(yield* Effect.flip(endSourceCapture(MATTER)), "reason", "missing");
      assert.propertyVal(
        yield* Effect.flip(
          startSourceCapture(MATTER, { ...request, input: { ...request.input, matter_ids: [] } }),
        ),
        "reason",
        "scope",
      );
      assert.propertyVal(
        yield* Effect.flip(
          startSourceCapture(absent, {
            ...request,
            input: { ...request.input, matter_ids: [absent] },
          }),
        ),
        "reason",
        "scope",
      );
      assert.deepStrictEqual(fixture.files.paths(), []);
      assert.isUndefined(yield* sourceCapture(MATTER));
      assert.isUndefined(yield* sourceCapture(absent));
    }).pipe(Effect.provide(fixture.layer));
  });

  it.effect("rejects a second start while the same matter's first save is running", () => {
    const fixture = fixtureForMatter();
    return Effect.gen(function* () {
      yield* ready;
      const { entered, release, service } = yield* heldWrite(yield* VaultFiles);
      const first = yield* Effect.forkChild(
        startSourceCapture(MATTER, capture()).pipe(Effect.provideService(VaultFiles, service)),
      );
      yield* Deferred.await(entered);
      const second = yield* Effect.forkChild(Effect.flip(startSourceCapture(MATTER, capture())));
      yield* Effect.yieldNow;
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(first);
      assert.strictEqual((yield* Fiber.join(second))._tag, "SourceCaptureRecoveryError");
      assert.deepStrictEqual(fixture.files.paths(), [PDF, PNG]);
    }).pipe(Effect.provide(fixture.layer));
  });

  it.effect(
    "keeps the checkpoint when a started attachment write finishes during interruption",
    () => {
      const fixture = fixtureForMatter();
      return Effect.gen(function* () {
        yield* ready;
        const { entered, release, service } = yield* heldWrite(yield* VaultFiles);
        const first = yield* Effect.forkChild(
          startSourceCapture(MATTER, capture()).pipe(Effect.provideService(VaultFiles, service)),
        );
        yield* Deferred.await(entered);
        const interrupting = yield* Effect.forkChild(Fiber.interrupt(first));
        yield* Effect.yieldNow;
        yield* Deferred.succeed(release, undefined);
        yield* Fiber.join(interrupting);
        assert.deepStrictEqual((yield* sourceCapture(MATTER))?.copied, [PDF]);
        assert.deepStrictEqual(fixture.files.paths(), [PDF]);

        assert.strictEqual((yield* resumeSourceCapture(MATTER)).path, NOTE);
        assert.deepStrictEqual(fixture.files.paths(), [PDF, PNG]);
      }).pipe(Effect.provide(fixture.layer));
    },
  );

  it.effect(
    "reuses the first copy after the second write failed and creates the source with its body once",
    () => {
      const fixture = fixtureForMatter();
      return Effect.gen(function* () {
        yield* ready;
        const vault = yield* VaultFiles;
        let writes = 0;
        const stopped = startSourceCapture(MATTER, capture()).pipe(
          Effect.provideService(VaultFiles, {
            ...vault,
            write: (...args) =>
              Effect.suspend(() => {
                writes += 1;
                return writes === 2 ? Effect.fail(writeFailed()) : vault.write(...args);
              }),
          }),
        );
        assert.instanceOf(yield* Effect.flip(stopped), NoteWriteError);
        assert.deepStrictEqual(fixture.files.paths(), [PDF]);
        assert.deepStrictEqual(yield* sourceCapture(MATTER), {
          subject: SUBJECT,
          text: capture().text,
          originals: ["test.pdf", "test.png"],
          copied: [PDF],
          pendingMoves: [],
          running: false,
        });

        const note = yield* resumeSourceCapture(MATTER);
        assert.strictEqual(note.path, NOTE);
        assert.deepStrictEqual(note.frontmatter["files"], [`[[${PDF}]]`, `[[${PNG}]]`]);
        assert.deepStrictEqual(fixture.files.paths(), [PDF, PNG]);
        assert.strictEqual(fixture.memory.body(NOTE), "Erste Zeile\nZweite Zeile.\n");
        assert.isUndefined(yield* sourceCapture(MATTER));
      }).pipe(Effect.provide(fixture.layer));
    },
  );

  it.effect(
    "reuses both copies if creating the note failed, then writes the note with its body in one call",
    () => {
      const fixture = fixtureForMatter();
      return Effect.gen(function* () {
        yield* ready;
        const store = yield* NoteStore;
        const stopped = startSourceCapture(MATTER, capture()).pipe(
          Effect.provideService(NoteStore, {
            ...store,
            create: () => Effect.fail(writeFailed()),
          }),
        );
        assert.instanceOf(yield* Effect.flip(stopped), NoteWriteError);
        assert.deepStrictEqual(fixture.files.paths(), [PDF, PNG]);
        assert.strictEqual((yield* sourceCapture(MATTER))?.notePath, undefined);

        const note = yield* resumeSourceCapture(MATTER).pipe(
          Effect.provideService(NoteStore, {
            ...store,
            update: () => Effect.die(new Error("a source must be created with its body")),
          }),
        );
        assert.strictEqual(note.path, NOTE);
        assert.strictEqual(fixture.memory.body(NOTE), "Erste Zeile\nZweite Zeile.\n");
        assert.deepStrictEqual(fixture.files.paths(), [PDF, PNG]);
      }).pipe(Effect.provide(fixture.layer));
    },
  );

  it.effect("keeps the stored source and retries only the outside originals that remain", () => {
    const fixture = fixtureForMatter();
    return Effect.gen(function* () {
      yield* ready;
      const local = yield* LocalFiles;
      const stopped = startSourceCapture(MATTER, capture(true)).pipe(
        Effect.provideService(LocalFiles, {
          ...local,
          remove: (file) =>
            file.name === "test.png"
              ? Effect.fail(new LocalFileRemoveError({ cause: new Error("test file is locked") }))
              : local.remove(file),
        }),
      );
      assert.instanceOf(yield* Effect.flip(stopped), LocalFileRemoveError);
      const progress = yield* sourceCapture(MATTER);
      assert.strictEqual(progress?.notePath, NOTE);
      assert.deepStrictEqual(progress?.pendingMoves, ["test.png"]);
      assert.deepStrictEqual(fixture.local.removed(), ["/outside/test.pdf"]);
      assert.strictEqual(fixture.memory.body(NOTE), "Erste Zeile\nZweite Zeile.\n");

      fixture.memory.seed(
        NOTE,
        { ...(yield* (yield* NoteStore).read(NOTE)).frontmatter, custom: "kept" },
        "Externe Änderung",
      );
      const note = yield* resumeSourceCapture(MATTER);
      assert.strictEqual(note.path, NOTE);
      assert.strictEqual(fixture.memory.body(NOTE), "Externe Änderung");
      assert.deepStrictEqual(fixture.files.paths(), [PDF, PNG]);
      assert.deepStrictEqual(fixture.local.removed(), ["/outside/test.pdf", "/outside/test.png"]);
    }).pipe(Effect.provide(fixture.layer));
  });

  it.effect("keeps an outside original when its stored vault copy has changed", () => {
    const fixture = fixtureForMatter();
    fixture.local.setFailing(true);
    return Effect.gen(function* () {
      yield* ready;
      assert.instanceOf(
        yield* Effect.flip(startSourceCapture(MATTER, capture(true))),
        LocalFileRemoveError,
      );
      fixture.files.seed(PDF, Uint8Array.of(255));
      fixture.local.setFailing(false);
      const failure = yield* Effect.flip(resumeSourceCapture(MATTER));
      assert.strictEqual(failure._tag, "SourceCaptureRecoveryError");
      assert.notInclude(fixture.local.removed(), "/outside/test.pdf");
      assert.deepStrictEqual((yield* sourceCapture(MATTER))?.pendingMoves, ["test.pdf"]);
    }).pipe(Effect.provide(fixture.layer));
  });

  it.effect("uses live note bytes over stale metadata before removing any outside original", () => {
    const fixture = fixtureForMatter();
    fixture.local.setFailing(true);
    return Effect.gen(function* () {
      yield* ready;
      assert.instanceOf(
        yield* Effect.flip(startSourceCapture(MATTER, capture(true))),
        LocalFileRemoveError,
      );
      const { frontmatter } = yield* (yield* NoteStore).read(NOTE);
      fixture.files.seed(
        NOTE,
        new TextEncoder().encode(newNoteText({ ...frontmatter, files: undefined }, "Extern")),
      );
      fixture.local.setFailing(false);
      const failure = yield* Effect.flip(resumeSourceCapture(MATTER));
      assert.strictEqual(failure._tag, "SourceCaptureRecoveryError");
      assert.deepStrictEqual(fixture.local.removed(), []);
      assert.deepStrictEqual((yield* sourceCapture(MATTER))?.pendingMoves, [
        "test.pdf",
        "test.png",
      ]);
    }).pipe(Effect.provide(fixture.layer));
  });

  it.effect(
    "keeps a pending capture and the outside files if the saved note is gone or reassigned",
    () => {
      const fixture = fixtureForMatter();
      fixture.local.setFailing(true);
      return Effect.gen(function* () {
        yield* ready;
        assert.instanceOf(
          yield* Effect.flip(startSourceCapture(MATTER, capture(true))),
          LocalFileRemoveError,
        );
        assert.propertyVal(
          yield* Effect.flip(startSourceCapture(MATTER, capture())),
          "reason",
          "pending",
        );
        const { frontmatter } = yield* (yield* NoteStore).read(NOTE);
        fixture.memory.removeOutside(NOTE);
        fixture.local.setFailing(false);
        assert.propertyVal(
          yield* Effect.flip(resumeSourceCapture(MATTER)),
          "reason",
          "changed-copy",
        );
        assert.deepStrictEqual(fixture.local.removed(), []);

        fixture.memory.seed(NOTE, { ...frontmatter, matter_ids: [matterId(6)] }, "Anderer Vorgang");
        assert.propertyVal(
          yield* Effect.flip(resumeSourceCapture(MATTER)),
          "reason",
          "changed-copy",
        );
        assert.deepStrictEqual(fixture.local.removed(), []);
        assert.deepStrictEqual(fixture.files.paths(), [PDF, PNG]);
        assert.deepStrictEqual((yield* sourceCapture(MATTER))?.pendingMoves, [
          "test.pdf",
          "test.png",
        ]);
      }).pipe(Effect.provide(fixture.layer));
    },
  );

  it.effect("ends the recovery without removing either copy and lets a new capture start", () => {
    const fixture = fixtureForMatter();
    fixture.local.setFailing(true);
    return Effect.gen(function* () {
      yield* ready;
      assert.instanceOf(
        yield* Effect.flip(startSourceCapture(MATTER, capture(true))),
        LocalFileRemoveError,
      );
      yield* endSourceCapture(MATTER);
      assert.isUndefined(yield* sourceCapture(MATTER));
      assert.deepStrictEqual(fixture.files.paths(), [PDF, PNG]);
      assert.deepStrictEqual(fixture.local.removed(), []);
      assert.strictEqual(fixture.memory.body(NOTE), "Erste Zeile\nZweite Zeile.\n");

      const newCapture = capture();
      const note = yield* startSourceCapture(MATTER, {
        ...newCapture,
        input: { ...newCapture.input, subject: "Zweiter Beleg" },
        files: [],
      });
      assert.strictEqual(note.path, "WEG Manager/Quellen/Zweiter Beleg.md");
      assert.deepStrictEqual(fixture.files.paths(), [PDF, PNG]);
    }).pipe(Effect.provide(fixture.layer));
  });
});

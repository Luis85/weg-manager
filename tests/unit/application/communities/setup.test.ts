import { Effect, Exit, Result } from "effect";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearSetupDraft,
  communityList,
  confirmSetup,
  proposeSetupCommunity,
  rememberSetupDraft,
  reviewSetup,
  setupCreated,
  setupDraft,
  type SetupRow,
} from "../../../../src/application/communities";
import { NoteStore, NoteWriteError, VaultFiles } from "../../../../src/application/notes";
import { DeviceStore } from "../../../../src/application/shell";
import { FOLDER, communityNote } from "../../../support/communities/fixture";
import { testRuntime } from "../../../support/runtime";

const opened: ReturnType<typeof testRuntime>[] = [];
afterEach(async () => {
  const runtimes = opened.splice(0);
  await Promise.all(runtimes.map(({ runtime }) => runtime.dispose()));
});

const fixture = async () => {
  const test = testRuntime();
  opened.push(test);
  await test.vaultReady();
  await vi.waitFor(async () =>
    expect(await test.runtime.runPromise(communityList)).toMatchObject({ ready: true }),
  );
  return test;
};

const row = (key: number, name: string, shortCode: string, color: string): SetupRow => ({
  key,
  input: { name, kind: "WEG", short_code: shortCode, color, unit_label: "Einheiten" },
});

const storeContents = NoteStore.use(({ list }) => list);

describe("community setup (PBI-75)", () => {
  it("proposes the next free code and first free colour without writing the vault or settings", async () => {
    const { runtime, notes, store } = await fixture();
    const first = await runtime.runPromise(
      proposeSetupCommunity({ name: "Wohnanlage Lindenstraße", kind: "WEG" }, []),
    );
    const second = await runtime.runPromise(
      proposeSetupCommunity({ name: "Wohnanlage Lindenhof", kind: "Tiefgarage" }, [
        { key: 1, input: first },
      ]),
    );
    expect(first).toMatchObject({ short_code: "WL", color: "teal", unit_label: "Einheiten" });
    expect(second).toMatchObject({ short_code: "WL2", color: "violet", unit_label: "Stellplätze" });
    const draft = {
      rows: [{ key: 1, input: first }],
      input: second,
      entryInput: first,
      step: "entry",
    } as const;
    await runtime.runPromise(rememberSetupDraft(draft));
    expect(await runtime.runPromise(setupDraft)).toEqual(draft);
    expect(await runtime.runPromise(storeContents)).toEqual([]);
    expect(notes.isFolder(FOLDER)).toBe(false);
    expect(store.saved()).toEqual([]);
  });

  it("marks the rows involved in a title, code or colour collision before creating any note", async () => {
    const { runtime } = await fixture();
    const a = row(1, "Dach", "DA", "teal");
    const b = row(2, "dach", "da", "teal");
    const checked = await runtime.runPromise(reviewSetup([a, b]));
    expect(checked.issues.filter(({ key }) => key === 2).map(({ issue }) => issue.code)).toEqual([
      "name.taken",
      "short-code.taken",
      "color.taken",
    ]);
    const refused = await runtime.runPromise(Effect.flip(confirmSetup(checked)));
    expect(refused._tag).toBe("SetupReviewChangedError");
    expect(await runtime.runPromise(storeContents)).toEqual([]);
  });

  it("waits for the initial vault read and refuses duplicated row identities", async () => {
    const test = testRuntime();
    opened.push(test);
    const a = row(1, "Dach", "DA", "teal");
    const first = await test.runtime.runPromise(reviewSetup([a]));
    expect((await test.runtime.runPromise(Effect.flip(confirmSetup(first))))._tag).toBe(
      "SetupReviewChangedError",
    );
    expect(await test.runtime.runPromise(storeContents)).toEqual([]);

    await test.vaultReady();
    await vi.waitFor(async () =>
      expect(await test.runtime.runPromise(communityList)).toMatchObject({ ready: true }),
    );
    const b = row(1, "Garage", "GA", "rust");
    const duplicate = await test.runtime.runPromise(reviewSetup([a, b]));
    expect(duplicate.issues).toEqual([]);
    expect((await test.runtime.runPromise(Effect.flip(confirmSetup(duplicate))))._tag).toBe(
      "SetupReviewChangedError",
    );
    expect(await test.runtime.runPromise(storeContents)).toEqual([]);
  });

  it("serializes concurrent confirmation of the same review without duplicate writes", async () => {
    const { runtime } = await fixture();
    const checked = await runtime.runPromise(reviewSetup([row(1, "Dach", "DA", "teal")]));
    const accept = () => runtime.runPromise(Effect.result(confirmSetup(checked)));
    const outcomes = await Promise.all([accept(), accept()]);
    expect(outcomes.filter(Result.isSuccess)).toHaveLength(1);
    expect(outcomes.filter(Result.isFailure).map(({ failure }) => failure._tag)).toEqual([
      "SetupReviewChangedError",
    ]);
    expect(await runtime.runPromise(storeContents)).toHaveLength(1);
  });

  it("rejects a stale review when a colliding community arrives and preserves edited wizard input", async () => {
    const { runtime, notes } = await fixture();
    const a = row(1, "Dach", "DA", "teal");
    const checked = await runtime.runPromise(reviewSetup([a]));
    const draft = { rows: [a], input: a.input, step: "review", review: checked } as const;
    await runtime.runPromise(rememberSetupDraft(draft));
    notes.seed(
      "Extern/Mit eigener Datei.md",
      communityNote(22, { short_code: "DA", color: "blue" }),
    );

    const refused = await runtime.runPromise(Effect.flip(confirmSetup(checked)));
    expect(refused._tag).toBe("SetupReviewChangedError");
    expect(await runtime.runPromise(setupDraft)).toEqual(draft);
    const fresh = await runtime.runPromise(reviewSetup([a]));
    expect(fresh.issues.map(({ issue }) => issue.code)).toEqual(["short-code.taken"]);
    expect(await runtime.runPromise(storeContents)).toHaveLength(1);
  });

  it("declines the exact planned path when an ordinary note appears in that folder", async () => {
    const { runtime, files } = await fixture();
    const a = row(1, "Dach", "DA", "teal");
    const checked = await runtime.runPromise(reviewSetup([a]));
    files.seed(`${FOLDER}/Dach.md`, new TextEncoder().encode("Eigene Notiz."));
    const refused = await runtime.runPromise(Effect.flip(confirmSetup(checked)));
    expect(refused._tag).toBe("SetupReviewChangedError");
    expect((await runtime.runPromise(reviewSetup([a]))).issues[0]?.issue.code).toBe("name.taken");
    expect(await runtime.runPromise(storeContents)).toEqual([]);
  });

  it("refuses confirmation when a synced community has reached disk before the vault lists it", async () => {
    const { runtime, files } = await fixture();
    const a = row(1, "Dach", "DA", "teal");
    const checked = await runtime.runPromise(reviewSetup([a]));
    const synced = [
      "---",
      "schema: weg-manager.community/v1",
      "id: community-00000000-0000-4000-8000-000000000022",
      "name: Extern",
      "short_code: DA",
      "color: blue",
      "kind: WEG",
      "unit_label: Einheiten",
      "---",
      "",
    ].join("\n");
    files.seed("Synchronisiert/Andere.md", new TextEncoder().encode(synced));
    const refused = await runtime.runPromise(
      VaultFiles.use((vault) =>
        Effect.flip(
          confirmSetup(checked).pipe(
            Effect.provideService(VaultFiles, { ...vault, listPaths: Effect.succeed([]) }),
          ),
        ),
      ),
    );
    expect(refused._tag).toBe("SetupReviewChangedError");
    expect(await runtime.runPromise(storeContents)).toEqual([]);
    const fresh = await runtime.runPromise(reviewSetup([a]));
    expect(fresh.issues.map(({ issue }) => issue.code)).toEqual(["short-code.taken"]);
  });

  it("allows confirmation when only an unrelated binary file has reached disk before listing", async () => {
    const { runtime, files } = await fixture();
    const checked = await runtime.runPromise(reviewSetup([row(1, "Dach", "DA", "teal")]));
    files.seed("Synchronisiert/Anlage.pdf");
    const completed = await runtime.runPromise(
      VaultFiles.use((vault) =>
        confirmSetup(checked).pipe(
          Effect.provideService(VaultFiles, { ...vault, listPaths: Effect.succeed([]) }),
        ),
      ),
    );
    expect(completed).toMatchObject([{ key: 1, name: "Dach" }]);
    expect(files.paths()).toEqual(["Synchronisiert/Anlage.pdf"]);
  });

  it("preserves an outside note arriving during the exact create instead of replacing it", async () => {
    const { runtime, notes } = await fixture();
    const a = row(1, "Dach", "DA", "teal");
    const checked = await runtime.runPromise(reviewSetup([a]));
    notes.holdWrites();
    const done = runtime.runPromise(Effect.flip(confirmSetup(checked)));
    const path = `${FOLDER}/Dach.md`;
    try {
      await vi.waitFor(() => expect(notes.heldWrites()).toBe(1));
      notes.seed(path, communityNote(22, { name: "Extern", short_code: "OUT" }), "Extern");
    } finally {
      notes.releaseWrites();
    }
    expect((await done)._tag).toBe("NoteWriteError");
    expect(await runtime.runPromise(setupCreated)).toEqual([]);
    expect(notes.body(path)).toBe("Extern");
    expect(await runtime.runPromise(storeContents)).toHaveLength(1);
  });

  it("reports written rows after a failed batch and resumes only the remaining rows from a fresh review", async () => {
    const { runtime } = await fixture();
    const a = row(1, "Dach", "DA", "teal");
    const b = row(2, "Garage", "GA", "rust");
    const checked = await runtime.runPromise(reviewSetup([a, b]));
    const failure = await runtime.runPromise(
      NoteStore.use((store) =>
        Effect.flip(
          confirmSetup(checked).pipe(
            Effect.provideService(NoteStore, {
              ...store,
              create: (note) =>
                note.name === "Garage"
                  ? Effect.fail(new NoteWriteError({ cause: new Error("Synthetic write failure") }))
                  : store.create(note),
            }),
          ),
        ),
      ),
    );
    expect(failure._tag).toBe("NoteWriteError");
    expect(await runtime.runPromise(setupCreated)).toMatchObject([{ key: 1, name: "Dach" }]);
    const stale = await runtime.runPromise(Effect.flip(confirmSetup(checked)));
    expect(stale._tag).toBe("SetupReviewChangedError");
    const fresh = await runtime.runPromise(reviewSetup([a, b]));
    expect(fresh.issues).toEqual([]);
    const completed = await runtime.runPromise(confirmSetup(fresh));
    expect(completed.map(({ key, name }) => [key, name])).toEqual([
      [1, "Dach"],
      [2, "Garage"],
    ]);
    expect((await runtime.runPromise(storeContents)).map(({ path }) => path)).toEqual([
      `${FOLDER}/Dach.md`,
      `${FOLDER}/Garage.md`,
    ]);
    expect(
      await runtime.runPromise(DeviceStore.use((device) => device.read("community-selection"))),
    ).toBe(completed[0]?.id);
    await runtime.runPromise(clearSetupDraft());
    expect(await runtime.runPromise(setupCreated)).toEqual([]);
  });

  it("uses a fresh snapshot after each write and stops before writing an externally occupied code", async () => {
    const { runtime, notes } = await fixture();
    const a = row(1, "Dach", "DA", "teal");
    const b = row(2, "Garage", "GA", "rust");
    const checked = await runtime.runPromise(reviewSetup([a, b]));
    const failure = await runtime.runPromise(
      NoteStore.use((store) =>
        Effect.flip(
          confirmSetup(checked).pipe(
            Effect.provideService(NoteStore, {
              ...store,
              create: (note) =>
                Effect.tap(store.create(note), () =>
                  Effect.sync(() =>
                    notes.seed(
                      "Extern/Stellplätze.md",
                      communityNote(22, {
                        short_code: "GA",
                        color: "amber",
                      }),
                    ),
                  ),
                ),
            }),
          ),
        ),
      ),
    );
    expect(failure._tag).toBe("SetupReviewChangedError");
    expect(await runtime.runPromise(setupCreated)).toMatchObject([{ key: 1, name: "Dach" }]);
    const fresh = await runtime.runPromise(reviewSetup([a, b]));
    expect(fresh.issues).toMatchObject([{ key: 2, issue: { code: "short-code.taken" } }]);
    expect((await runtime.runPromise(storeContents)).map(({ path }) => path)).toEqual([
      "Extern/Stellplätze.md",
      `${FOLDER}/Dach.md`,
    ]);
  });

  it("does not claim a saved row that the external vault removed before another review", async () => {
    const { runtime, notes } = await fixture();
    const a = row(1, "Dach", "DA", "teal");
    const checked = await runtime.runPromise(reviewSetup([a]));
    const [created] = await runtime.runPromise(confirmSetup(checked));
    if (created === undefined) throw new Error("Missing created community");
    notes.removeOutside(created.path);
    const refused = await runtime.runPromise(Effect.flip(reviewSetup([a])));
    expect(refused._tag).toBe("SetupReviewChangedError");
    expect(await runtime.runPromise(storeContents)).toEqual([]);
  });

  it("refuses a recorded row whose required community fields were broken externally", async () => {
    const { runtime, notes } = await fixture();
    const a = row(1, "Dach", "DA", "teal");
    const checked = await runtime.runPromise(reviewSetup([a]));
    const [created] = await runtime.runPromise(confirmSetup(checked));
    if (created === undefined) throw new Error("Missing created community");
    notes.seed(created.path, communityNote(1, { id: created.id, short_code: undefined }));

    const refused = await runtime.runPromise(Effect.flip(reviewSetup([a])));
    expect(refused._tag).toBe("SetupReviewChangedError");
    expect(await runtime.runPromise(storeContents)).toHaveLength(1);
  });

  it("reports a changed vault if the last written note is broken before selection", async () => {
    const { runtime, notes } = await fixture();
    const checked = await runtime.runPromise(reviewSetup([row(1, "Dach", "DA", "teal")]));
    const refused = await runtime.runPromise(
      NoteStore.use((store) =>
        Effect.flip(
          confirmSetup(checked).pipe(
            Effect.provideService(NoteStore, {
              ...store,
              create: (input) =>
                Effect.tap(store.create(input), (written) =>
                  Effect.sync(() =>
                    notes.seed(written.path, { ...written.frontmatter, short_code: undefined }),
                  ),
                ),
            }),
          ),
        ),
      ),
    );
    expect(refused._tag).toBe("SetupReviewChangedError");
    expect(await runtime.runPromise(setupCreated)).toMatchObject([{ key: 1, name: "Dach" }]);
    expect(await runtime.runPromise(storeContents)).toHaveLength(1);
  });

  it("checkpoints a completed write when the view closes during that write", async () => {
    const { runtime, notes } = await fixture();
    const a = row(1, "Dach", "DA", "teal");
    const b = row(2, "Garage", "GA", "rust");
    const checked = await runtime.runPromise(reviewSetup([a, b]));
    const view = new AbortController();
    notes.holdWrites();
    const done = runtime.runPromiseExit(confirmSetup(checked), { signal: view.signal });
    try {
      await vi.waitFor(() => expect(notes.heldWrites()).toBe(1));
      view.abort();
    } finally {
      notes.releaseWrites();
    }

    expect(Exit.isFailure(await done)).toBe(true);
    expect(await runtime.runPromise(setupCreated)).toMatchObject([{ key: 1, name: "Dach" }]);
    const fresh = await runtime.runPromise(reviewSetup([a, b]));
    const finished = await runtime.runPromise(confirmSetup(fresh));
    expect(finished.map(({ key }) => key)).toEqual([1, 2]);
    expect(await runtime.runPromise(storeContents)).toHaveLength(2);
  });
});

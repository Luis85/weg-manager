import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  classifySourceContent,
  confirmSourceClassification,
  originalClaimUnchanged,
  originalDisclosure,
  readSourceClassification,
  sourceList,
  type ClassifiedSourceItem,
} from "../../../../src/application/matters";
import { NoteStore, rebuildNoteIndex, VaultFiles } from "../../../../src/application/notes";
import { sourceType } from "../../../../src/domain/matters";
import { testAdapters } from "../../../support/adapters";
import {
  AW,
  FOLDER,
  communityId,
  communityNote,
  matterId,
  matterNote,
  ready,
  stored,
} from "../../../support/matters/fixture";

const SOURCE_PATH = "WEG Manager/Quellen/Eingang.md";
const ORIGINAL = "WEG Manager/Quellen/AW/Vorab.pdf";
const ANOTHER = "WEG Manager/Quellen/AW/Foto.jpg";
const TEXT = "Inhalt der Nachricht.";
const TG = communityId(102);
const factual = { classification: "information", reason: "" };

const fixture = () => {
  const { adapters, notes, files } = testAdapters();
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101, { short_code: "AW" }));
  notes.seed("WEG Manager/Gemeinschaften/B.md", communityNote(102, { short_code: "TG" }));
  notes.seed(FOLDER + "/Vorgang.md", matterNote(5));
  notes.seed(
    SOURCE_PATH,
    {
      schema: "weg-manager.source/v1",
      id: "source-00000000-0000-4000-8000-000000000001",
      community_id: AW,
      matter_ids: [matterId(5)],
      subject: "Eingang",
      origin: "Postfach",
      kind: "portal",
      portal_reviewed_on: "2026-11-28",
      files: ["[[Vorab.pdf]]", "[[" + ANOTHER + "]]"],
    },
    TEXT,
  );
  files.seed(ORIGINAL, new Uint8Array([1, 2, 3]));
  files.seed(ANOTHER, new Uint8Array([4, 5, 6]));
  let updateCountdown = 0;
  const noteStore = Layer.effect(
    NoteStore,
    Effect.map(NoteStore, (base) =>
      NoteStore.of({
        ...base,
        update: (path, change, body) => {
          if (path !== SOURCE_PATH || updateCountdown === 0 || --updateCountdown !== 0)
            return base.update(path, change, body);
          return Effect.andThen(
            base.update(
              path,
              () => Result.succeed({}),
              () => "Inhalt wurde geändert.",
            ),
            base.update(path, change, body),
          );
        },
      }),
    ),
  ).pipe(Layer.provide(notes.layer));
  return {
    files,
    notes,
    changeTextDuringSave: () => {
      updateCountdown = 2;
    },
    layer: appServicesLayer({ ...adapters, noteStore }, { language: "de", developmentMode: false }),
  };
};

const sourceRow = Effect.map(sourceList, ({ records }) => {
  const source = records[0];
  assert.isDefined(source);
  return source;
});

const currentSource = Effect.map(stored(SOURCE_PATH), (note) => {
  const decoded = sourceType.decode(note);
  if (decoded.kind !== "editable") throw new Error("Expected an editable source.");
  return decoded;
});

const original = (
  view: { readonly originals: readonly ClassifiedSourceItem[] },
  path = ORIGINAL,
) => {
  const item = view.originals.find(
    (row) => row.target.kind === "original" && row.target.path === path,
  );
  assert.isDefined(item);
  return item;
};

describe("classifying a source and an original separately (PBI-26)", () => {
  it.effect("requires a separate deliberate check and leaves portal review independent", () => {
    const fixtures = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const source = yield* sourceRow;
      const first = yield* readSourceClassification(source);
      assert.strictEqual(first.body, TEXT);
      assert.strictEqual(first.text.state, "unclassified");
      assert.strictEqual(original(first).state, "unclassified");
      assert.strictEqual(yield* originalDisclosure(yield* currentSource, ORIGINAL), "unreviewed");
      yield* classifySourceContent(source, original(first), factual);
      const classified = original(yield* readSourceClassification(source));
      assert.strictEqual(classified.state, "unreviewed");
      assert.strictEqual(yield* originalDisclosure(yield* currentSource, ORIGINAL), "unreviewed");
      yield* confirmSourceClassification(source, classified);
      const reviewed = yield* readSourceClassification(source);
      assert.strictEqual(original(reviewed).state, "reviewed");
      assert.strictEqual(reviewed.text.state, "unclassified");
      assert.strictEqual(original(reviewed, ANOTHER).state, "unclassified");
      assert.strictEqual(yield* originalDisclosure(yield* currentSource, ORIGINAL), "allowed");
      assert.strictEqual(
        (yield* stored(SOURCE_PATH)).frontmatter["portal_reviewed_on"],
        "2026-11-28",
      );
    }).pipe(Effect.provide(fixtures.layer));
  });

  it.effect(
    "appends independent updates and blocks reuse after a reasoned correction and until explicit re-review",
    () => {
      const fixtures = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const source = yield* sourceRow;
        const view = yield* readSourceClassification(source);
        yield* Effect.all(
          [
            classifySourceContent(source, view.text, factual),
            classifySourceContent(source, original(view), factual),
          ],
          { concurrency: 2 },
        );
        const classified = original(yield* readSourceClassification(source));
        yield* confirmSourceClassification(source, classified);
        const reviewed = original(yield* readSourceClassification(source));
        const denied = yield* Effect.flip(
          classifySourceContent(source, reviewed, { classification: "private", reason: "" }),
        );
        assert.deepInclude(denied, { _tag: "InvalidSourceClassificationError", reason: "field" });
        yield* classifySourceContent(source, reviewed, {
          classification: "private",
          reason: "Persönlicher Bezug",
        });
        assert.strictEqual(yield* originalDisclosure(yield* currentSource, ORIGINAL), "private");
        const privateItem = original(yield* readSourceClassification(source));
        assert.deepInclude(privateItem.history.at(-1), {
          previous: "information",
          classification: "private",
          reviewed: false,
          reason: "Persönlicher Bezug",
        });
        yield* classifySourceContent(source, privateItem, {
          classification: "information",
          reason: "Neue Einschätzung",
        });
        assert.strictEqual(yield* originalDisclosure(yield* currentSource, ORIGINAL), "unreviewed");
        const end = yield* readSourceClassification(source);
        assert.lengthOf(original(end).history, 4);
        assert.lengthOf(end.text.history, 1);
      }).pipe(Effect.provide(fixtures.layer));
    },
  );

  it.effect(
    "checks actual bytes again and invalidates approval when a canonical original is renamed",
    () => {
      const fixtures = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const source = yield* sourceRow;
        yield* classifySourceContent(
          source,
          original(yield* readSourceClassification(source)),
          factual,
        );
        const snapshot = original(yield* readSourceClassification(source));
        fixtures.files.seed(ORIGINAL, new Uint8Array([8, 2, 3]));
        const stale = yield* Effect.flip(confirmSourceClassification(source, snapshot));
        assert.deepInclude(stale, { _tag: "InvalidSourceClassificationError", reason: "stale" });
        yield* confirmSourceClassification(
          source,
          original(yield* readSourceClassification(source)),
        );
        fixtures.files.seed(ORIGINAL, new Uint8Array([9, 2, 3]));
        assert.strictEqual(yield* originalDisclosure(yield* currentSource, ORIGINAL), "stale");
        const moved = "WEG Manager/Quellen/AW/Neuer Name.pdf";
        fixtures.files.remove(ORIGINAL);
        fixtures.files.seed(moved, new Uint8Array([8, 2, 3]));
        yield* NoteStore.use((store) =>
          store.update(SOURCE_PATH, () =>
            Result.succeed({ set: { files: ["[[Neuer Name.pdf]]", "[[" + ANOTHER + "]]"] } }),
          ),
        );
        yield* rebuildNoteIndex;
        assert.strictEqual(
          original(yield* readSourceClassification(yield* sourceRow), moved).state,
          "unclassified",
        );
        assert.strictEqual(yield* originalDisclosure(yield* currentSource, moved), "unreviewed");
      }).pipe(Effect.provide(fixtures.layer));
    },
  );

  it.effect(
    "fails closed for stale source scope, the latest malformed history and a body edited in the atomic callback",
    () => {
      const fixtures = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const source = yield* sourceRow;
        const view = yield* readSourceClassification(source);
        fixtures.changeTextDuringSave();
        const changed = yield* Effect.flip(classifySourceContent(source, view.text, factual));
        assert.deepInclude(changed, { _tag: "InvalidSourceClassificationError", reason: "stale" });
        assert.isUndefined((yield* stored(SOURCE_PATH)).frontmatter["classification_history"]);
        yield* NoteStore.use((store) =>
          store.update(SOURCE_PATH, () =>
            Result.succeed({ set: { classification_history: ["broken"] } }),
          ),
        );
        assert.strictEqual(yield* originalDisclosure(yield* currentSource, ORIGINAL), "stale");
        const malformed = yield* Effect.flip(readSourceClassification(source));
        assert.deepInclude(malformed, {
          _tag: "InvalidSourceClassificationError",
          reason: "history",
        });
        yield* NoteStore.use((store) =>
          store.update(SOURCE_PATH, () =>
            Result.succeed({ set: { community_id: TG }, remove: ["classification_history"] }),
          ),
        );
        const rescoped = yield* Effect.flip(readSourceClassification(source));
        assert.deepInclude(rescoped, { _tag: "InvalidSourceClassificationError", reason: "stale" });
      }).pipe(Effect.provide(fixtures.layer));
    },
  );

  it.effect("honors a private correction filed while the outward proof reads binary bytes", () => {
    const fixtures = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const row = yield* sourceRow;
      yield* classifySourceContent(row, original(yield* readSourceClassification(row)), factual);
      yield* confirmSourceClassification(row, original(yield* readSourceClassification(row)));
      const prior = yield* currentSource;
      assert.isTrue(yield* originalClaimUnchanged(prior));
      yield* NoteStore.use((store) =>
        store.update(SOURCE_PATH, () =>
          Result.succeed({ set: { portal_reviewed_on: "2026-11-29" } }),
        ),
      );
      assert.isTrue(yield* originalClaimUnchanged(prior));
      const previous = original(yield* readSourceClassification(row)).history.at(-1);
      assert.isDefined(previous);
      const retained = prior.values.classification_history ?? [];
      const corrected = {
        ...previous,
        previous: "information",
        classification: "private",
        reviewed: false,
        reason: "Private Anlage",
      };
      const adapter = yield* VaultFiles;
      const racing = VaultFiles.of({
        ...adapter,
        read: (path) =>
          Effect.andThen(
            Effect.sync(() =>
              fixtures.notes.seed(
                SOURCE_PATH,
                {
                  ...prior.frontmatter,
                  classification_history: [...retained, JSON.stringify(corrected)],
                },
                TEXT,
              ),
            ),
            adapter.read(path),
          ),
      });
      const disclosure = yield* originalDisclosure(prior, ORIGINAL).pipe(
        Effect.provideService(VaultFiles, racing),
      );
      assert.strictEqual(disclosure, "private");
      assert.isFalse(yield* originalClaimUnchanged(prior));
    }).pipe(Effect.provide(fixtures.layer));
  });
});

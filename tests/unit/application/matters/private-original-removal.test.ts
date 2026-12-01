import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { sourceList } from "../../../../src/application/matters";
import {
  decideOriginalRemoval,
  previewOriginalRemoval,
} from "../../../../src/application/matters/private-original-removal";
import { NoteTrashError, VaultFiles } from "../../../../src/application/notes";
import { testAdapters } from "../../../support/adapters";
import { AW, communityId, communityNote, ready, stored } from "../../../support/matters/fixture";
import { originalClassificationHistory } from "../../../support/matters/classification";

const SOURCE = "WEG Manager/Quellen/Eingang.md";
const ALIAS = "WEG Manager/Quellen/Weitere Quelle.md";
const BUNDLE = "WEG Manager/Nachrichtenbündel/Entwurf.md";
const RECEIPT = "WEG Manager/Versandnachweise/Beleg.md";
const OUTPUT = "WEG Manager/Ausgabestände/Sachstand.md";
const ORIGINAL = "WEG Manager/Quellen/AW/Privat.pdf";
const REMAINING = "WEG Manager/Quellen/AW/Dach.pdf";
const BODY = "Eigenständiger Sachstand";
const BYTES = Uint8Array.of(1, 2, 3);
const REMOVE = { decision: "remove", reason: "unnecessary", confirmed: true } as const;
const KEEP = { decision: "retain", reason: "required", confirmed: true } as const;

const sourceValues = (number: number, files: string[], community_id = AW) => ({
  schema: "weg-manager.source/v1",
  id: `source-00000000-0000-4000-8000-00000000000${number}`,
  subject: "Eingang",
  kind: "document",
  origin: "Ablage",
  community_id,
  files,
});

const outboxValues = (type: string, files: string[]) => ({
  schema: `weg-manager.${type}/v1`,
  id: `${type}-00000000-0000-4000-8000-000000000001`,
  community_id: AW,
  attachment_paths: files,
});

const fixture = () => {
  const { adapters, notes, files } = testAdapters();
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101));
  const source = sourceValues(1, ["[[Privat.pdf|Anlage]]", `[[${REMAINING}]]`]);
  notes.seed(
    SOURCE,
    {
      ...source,
      classification_history: [
        ...originalClassificationHistory(source, ORIGINAL, BYTES, "private"),
        ...originalClassificationHistory(source, REMAINING),
      ],
    },
    BODY,
  );
  notes.seed(ALIAS, sourceValues(2, [`[[${ORIGINAL}]]`]));
  notes.seed(
    BUNDLE,
    { ...outboxValues("message-bundle", [ORIGINAL, REMAINING]), tag: "unrelated" },
    BODY,
  );
  notes.seed(
    RECEIPT,
    { ...outboxValues("dispatch", [ORIGINAL]), removed_attachment_count: 2 },
    BODY,
  );
  files.seed(ORIGINAL, BYTES);
  files.seed(REMAINING);
  let rejectTrash = false;
  let moveBeforeTrash = false;
  const vaultFiles = Layer.effect(
    VaultFiles,
    Effect.map(VaultFiles, (base) =>
      VaultFiles.of({
        ...base,
        trashOriginal: (path, digest) =>
          Effect.suspend(() => {
            if (moveBeforeTrash) {
              files.remove(path);
              files.seed("WEG Manager/Quellen/AW/Umbenannt.pdf", BYTES);
            }
            if (rejectTrash)
              return Effect.fail(new NoteTrashError({ cause: "injected trash failure" }));
            return base.trashOriginal(path, digest);
          }),
      }),
    ),
  ).pipe(Layer.provide(files.layer));
  return {
    layer: appServicesLayer(
      { ...adapters, vaultFiles },
      { language: "de", developmentMode: false },
    ),
    files,
    notes,
    rejectTrash: () => {
      rejectTrash = true;
    },
    moveBeforeTrash: () => {
      moveBeforeTrash = true;
    },
  };
};

const sourceRow = Effect.map(sourceList, ({ records }) => {
  const row = records.find(({ path }) => path === SOURCE);
  assert.isDefined(row);
  return row;
});

describe("controlled removal of a linked original (PBI-27)", () => {
  it.effect("detaches the original from a reviewed output as a known local copy (PBI-28)", () => {
    const fixtures = fixture();
    fixtures.notes.seed(OUTPUT, outboxValues("output", [ORIGINAL, REMAINING]), BODY);
    return Effect.gen(function* () {
      yield* ready;
      const shown = yield* previewOriginalRemoval(yield* sourceRow, ORIGINAL);
      assert.isFalse(shown.blocked);
      assert.deepInclude(shown.references, { kind: "copy", path: OUTPUT });
      yield* decideOriginalRemoval(shown, REMOVE);
      assert.deepInclude((yield* stored(OUTPUT)).frontmatter, {
        attachment_paths: [REMAINING],
        removed_attachment_count: 1,
      });
      assert.strictEqual(fixtures.notes.body(OUTPUT), BODY);
    }).pipe(Effect.provide(fixtures.layer));
  });

  it.effect(
    "previews every known reference and copies, then trashes just the selected file",
    () => {
      const fixtures = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const shown = yield* previewOriginalRemoval(yield* sourceRow, ORIGINAL);
        assert.isFalse(shown.blocked);
        assert.sameDeepMembers(shown.references, [
          { kind: "reference", path: SOURCE },
          { kind: "reference", path: ALIAS },
          { kind: "reference", path: BUNDLE },
          { kind: "copy", path: RECEIPT },
        ]);

        yield* decideOriginalRemoval(shown, REMOVE);

        const source = (yield* stored(SOURCE)).frontmatter;
        assert.deepEqual(source["files"], [`[[${REMAINING}]]`]);
        assert.notInclude(JSON.stringify(source), "Privat.pdf");
        assert.include(JSON.stringify(source), REMAINING);
        assert.include(String(source["retention_history"]), '"decision":"remove"');
        assert.notInclude(JSON.stringify((yield* stored(ALIAS)).frontmatter), "Privat.pdf");
        assert.deepInclude((yield* stored(BUNDLE)).frontmatter, {
          attachment_paths: [REMAINING],
          removed_attachment_count: 1,
          tag: "unrelated",
        });
        assert.deepInclude((yield* stored(RECEIPT)).frontmatter, { removed_attachment_count: 3 });
        assert.notInclude(JSON.stringify((yield* stored(RECEIPT)).frontmatter), "Privat.pdf");
        assert.deepEqual(fixtures.files.paths(), [REMAINING]);
        assert.deepEqual(fixtures.files.trashed(), [ORIGINAL]);
      }).pipe(Effect.provide(fixtures.layer));
    },
  );

  it.effect(
    "blocks unsupported native and foreign references while allowing a path-free retention decision",
    () => {
      const fixtures = fixture();
      fixtures.notes.seed("WEG Manager/Gemeinschaften/B.md", communityNote(102));
      fixtures.notes.seed(ALIAS, sourceValues(2, ["[[Privat.pdf]]"], communityId(102)));
      fixtures.files.seedReference(ORIGINAL, { notePath: "Meine Notiz.md" });
      return Effect.gen(function* () {
        yield* ready;
        const shown = yield* previewOriginalRemoval(yield* sourceRow, ORIGINAL);
        assert.isTrue(shown.blocked);
        assert.deepInclude(shown.references, { kind: "unsupported", path: "Meine Notiz.md" });
        assert.notInclude(JSON.stringify(shown.references), ALIAS);
        assert.isTrue(yield* Effect.isFailure(decideOriginalRemoval(shown, REMOVE)));
        yield* decideOriginalRemoval(shown, KEEP);
        const source = (yield* stored(SOURCE)).frontmatter;
        assert.include(String(source["retention_history"]), '"decision":"retain"');
        assert.notInclude(String(source["retention_history"]), "Privat.pdf");
        assert.deepEqual(fixtures.files.trashed(), []);
      }).pipe(Effect.provide(fixtures.layer));
    },
  );

  it.effect(
    "rejects an unconfirmed, changed-byte, or newly referenced original without edits",
    () => {
      const fixtures = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const source = yield* sourceRow;
        const shown = yield* previewOriginalRemoval(source, ORIGINAL);
        assert.isTrue(
          yield* Effect.isFailure(decideOriginalRemoval(shown, { ...REMOVE, confirmed: false })),
        );
        fixtures.files.seed(ORIGINAL, Uint8Array.of(3, 2, 1));
        assert.isTrue(yield* Effect.isFailure(decideOriginalRemoval(shown, REMOVE)));

        const updated = yield* previewOriginalRemoval(source, ORIGINAL);
        fixtures.files.seedReference(ORIGINAL, { notePath: "Neue Notiz.md" });
        assert.isTrue(yield* Effect.isFailure(decideOriginalRemoval(updated, REMOVE)));
        assert.deepEqual((yield* stored(SOURCE)).frontmatter["files"], [
          "[[Privat.pdf|Anlage]]",
          `[[${REMAINING}]]`,
        ]);
        assert.deepEqual(fixtures.files.trashed(), []);
      }).pipe(Effect.provide(fixtures.layer));
    },
  );

  it.effect(
    "cleans a positively matching classification even when its source has no live attachment link",
    () => {
      const fixtures = fixture();
      const alias = sourceValues(2, []);
      fixtures.notes.seed(ALIAS, {
        ...alias,
        classification_history: originalClassificationHistory(alias, ORIGINAL, BYTES),
      });
      return Effect.gen(function* () {
        yield* ready;
        const shown = yield* previewOriginalRemoval(yield* sourceRow, ORIGINAL);
        assert.deepInclude(shown.references, { kind: "reference", path: ALIAS });
        yield* decideOriginalRemoval(shown, REMOVE);
        const saved = (yield* stored(ALIAS)).frontmatter;
        assert.deepEqual(saved["classification_history"], []);
        assert.include(String(saved["retention_history"]), '"decision":"remove"');
      }).pipe(Effect.provide(fixtures.layer));
    },
  );

  it.effect(
    "flags detached same-byte history instead of guessing the identity of an old original",
    () => {
      const fixtures = fixture();
      const alias = sourceValues(2, []);
      fixtures.notes.seed(ALIAS, {
        ...alias,
        classification_history: originalClassificationHistory(
          alias,
          "WEG Manager/Quellen/AW/Früher.pdf",
          BYTES,
        ),
      });
      return Effect.gen(function* () {
        yield* ready;
        const shown = yield* previewOriginalRemoval(yield* sourceRow, ORIGINAL);
        assert.isTrue(shown.blocked);
        assert.deepInclude(shown.references, { kind: "unsupported", path: ALIAS });
        assert.isTrue(yield* Effect.isFailure(decideOriginalRemoval(shown, REMOVE)));
        assert.deepEqual(fixtures.files.bytes(ORIGINAL), BYTES);
      }).pipe(Effect.provide(fixtures.layer));
    },
  );

  it.effect("recovers original references and decisions when the trash move fails", () => {
    const fixtures = fixture();
    fixtures.rejectTrash();
    return Effect.gen(function* () {
      yield* ready;
      const before = yield* Effect.forEach([SOURCE, ALIAS, BUNDLE, RECEIPT], stored);
      const shown = yield* previewOriginalRemoval(yield* sourceRow, ORIGINAL);
      assert.isTrue(yield* Effect.isFailure(decideOriginalRemoval(shown, REMOVE)));
      const after = yield* Effect.forEach([SOURCE, ALIAS, BUNDLE, RECEIPT], stored);
      assert.deepEqual(after, before);
      assert.deepEqual(fixtures.files.bytes(ORIGINAL), BYTES);
    }).pipe(Effect.provide(fixtures.layer));
  });

  it.effect("restores repaired notes when the file disappears independently before trash", () => {
    const fixtures = fixture();
    fixtures.moveBeforeTrash();
    return Effect.gen(function* () {
      yield* ready;
      const before = yield* Effect.forEach([SOURCE, ALIAS, BUNDLE, RECEIPT], stored);
      const shown = yield* previewOriginalRemoval(yield* sourceRow, ORIGINAL);
      assert.isTrue(yield* Effect.isFailure(decideOriginalRemoval(shown, REMOVE)));
      assert.deepEqual(yield* Effect.forEach([SOURCE, ALIAS, BUNDLE, RECEIPT], stored), before);
      assert.deepEqual(fixtures.files.trashed(), []);
    }).pipe(Effect.provide(fixtures.layer));
  });

  it.effect("reports recovery when the trash fails after the old path disappears", () => {
    const fixtures = fixture();
    fixtures.moveBeforeTrash();
    fixtures.rejectTrash();
    return Effect.gen(function* () {
      yield* ready;
      const shown = yield* previewOriginalRemoval(yield* sourceRow, ORIGINAL);
      const failure = yield* Effect.flip(decideOriginalRemoval(shown, REMOVE));
      assert.deepInclude(failure, { _tag: "InvalidRetentionDecisionError", reason: "recovery" });
      assert.deepEqual((yield* stored(BUNDLE)).frontmatter["attachment_paths"], [REMAINING]);
    }).pipe(Effect.provide(fixtures.layer));
  });
});

import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { matterList } from "../../../../src/application/matters";
import { NoteStore, rebuildNoteIndex } from "../../../../src/application/notes";
import {
  copyMessageBundle,
  copyMessageBundleAttachments,
  createMessageBundle,
  messageBundleList,
  outboxCandidates,
  previewMessageBundle,
  readBundleAttachmentDisclosure,
} from "../../../../src/application/outbox";
import { parseSourceClassificationHistory } from "../../../../src/domain/matters";
import { AW, FOLDER, MANAGER, matterId, ready, stored } from "../../../support/matters/fixture";
import {
  COMMUNITY,
  ENGLISH_CLOSING,
  ORDERED,
  OTHER_MATTER,
  OTHER_SCOPE,
  RELATED,
  SOURCE_PATH,
  TG,
  decisionPath,
  draftId,
  draftPath,
  fixture,
  request,
  savedFixture,
} from "./message-bundle-fixture";

describe("community and occasion message bundles (PBI-18)", () => {
  it.effect(
    "blocks a legacy unchecked original while still copying the authored text (PBI-26)",
    () => {
      const { layer, clipboard } = fixture();
      return Effect.gen(function* () {
        const { preview, bundle } = yield* savedFixture;
        const review = { text: preview.text, attachmentPaths: [RELATED] };
        yield* copyMessageBundle(bundle, review);
        const attachments = yield* Effect.result(copyMessageBundleAttachments(bundle, review));
        assert.isTrue(Result.isFailure(attachments));
        assert.deepStrictEqual(clipboard.writes(), [preview.text]);
      }).pipe(Effect.provide(layer));
    },
  );

  for (const alias of ["private", "malformed", "invalid-identity"] as const) {
    it.effect(`does not bypass a ${alias} alias outside the bundled matters`, () => {
      const { layer, clipboard } = fixture({ reviewedOriginal: true, alias });
      return Effect.gen(function* () {
        const { preview, bundle } = yield* savedFixture;
        const review = { text: preview.text, attachmentPaths: [RELATED] };
        const [original] = yield* readBundleAttachmentDisclosure(bundle, review);
        assert.isDefined(original);
        assert.strictEqual(original.disclosure, alias === "private" ? "private" : "unreviewed");
        const refused = yield* Effect.flip(copyMessageBundleAttachments(bundle, review));
        assert.deepInclude(refused, { _tag: "InvalidMessageBundleError", reason: "disclosure" });
        assert.deepStrictEqual(clipboard.writes(), []);
      }).pipe(Effect.provide(layer));
    });
  }

  it.effect("copies only the explicitly selected reviewed subset and checks current bytes", () => {
    const { layer, clipboard, files } = fixture({ reviewedOriginal: true, extraOriginal: true });
    return Effect.gen(function* () {
      yield* ready;
      const preview = yield* previewMessageBundle(request);
      const attachmentPaths = [RELATED, OTHER_MATTER];
      yield* createMessageBundle(preview, attachmentPaths);
      yield* rebuildNoteIndex;
      const bundle = (yield* messageBundleList).records[0];
      assert.isDefined(bundle);
      const review = { text: preview.text, attachmentPaths };
      yield* Effect.flip(copyMessageBundleAttachments(bundle, review));
      yield* Effect.flip(copyMessageBundleAttachments(bundle, review, [OTHER_SCOPE]));
      assert.strictEqual(
        yield* copyMessageBundleAttachments(bundle, review, [RELATED]),
        "Angebot.pdf",
      );
      files.seed(RELATED, new Uint8Array([2]));
      const stale = yield* Effect.flip(copyMessageBundleAttachments(bundle, review, [RELATED]));
      assert.deepInclude(stale, { _tag: "InvalidMessageBundleError", reason: "disclosure" });
      assert.deepStrictEqual(clipboard.writes(), ["Angebot.pdf"]);
    }).pipe(Effect.provide(layer));
  });

  it.effect("requires a nonempty selection drawn entirely from the saved bundle", () => {
    const { layer, clipboard } = fixture({
      reviewedOriginal: true,
      extraOriginal: true,
      reviewedExtraOriginal: true,
    });
    return Effect.gen(function* () {
      const { preview, bundle } = yield* savedFixture;
      const extra = preview.attachments.find(({ path }) => path === OTHER_MATTER);
      assert.isDefined(extra);
      assert.isUndefined(extra.disclosure);
      const review = { text: preview.text, attachmentPaths: [RELATED] };
      const outside = yield* Effect.flip(
        copyMessageBundleAttachments(bundle, review, [RELATED, OTHER_MATTER]),
      );
      assert.deepInclude(outside, { _tag: "InvalidMessageBundleError", reason: "attachment" });
      const empty = yield* Effect.flip(copyMessageBundleAttachments(bundle, review, []));
      assert.deepInclude(empty, { _tag: "InvalidMessageBundleError", reason: "disclosure" });
      assert.deepStrictEqual(clipboard.writes(), []);
    }).pipe(Effect.provide(layer));
  });

  it.effect("refuses a source when another linked matter has moved outside the community", () => {
    const { layer, clipboard, notes } = fixture({
      reviewedOriginal: true,
      additionalSourceMatter: 8,
    });
    return Effect.gen(function* () {
      const { preview, bundle } = yield* savedFixture;
      const review = { text: preview.text, attachmentPaths: [RELATED] };
      const path = FOLDER + "/Vorgang 8.md";
      notes.seed(path, { ...(yield* stored(path)).frontmatter, community_id: TG });
      const indexed = (yield* matterList).records.find(({ id }) => id === matterId(8));
      assert.strictEqual(indexed?.values.community_id, AW);
      assert.isTrue(
        Result.isFailure(yield* Effect.result(copyMessageBundleAttachments(bundle, review))),
      );
      assert.deepStrictEqual(clipboard.writes(), []);
    }).pipe(Effect.provide(layer));
  });

  it.effect("refuses an original made private while checking its second source claim", () => {
    const { layer, clipboard, notes, observeFileReads } = fixture({
      reviewedOriginal: true,
      alias: "reviewed",
    });
    return Effect.gen(function* () {
      const { preview, bundle } = yield* savedFixture;
      const review = { text: preview.text, attachmentPaths: [RELATED] };
      const { frontmatter } = yield* stored(SOURCE_PATH);
      const rawHistory = frontmatter["classification_history"];
      if (!Array.isArray(rawHistory))
        throw new Error("Fixture is missing its classification history");
      const history: readonly unknown[] = rawHistory;
      const previous = parseSourceClassificationHistory(history)?.at(-1);
      assert.isDefined(previous);
      const privateEvent = JSON.stringify({
        ...previous,
        at: "2026-11-29T12:02:00.000Z",
        previous: "information",
        classification: "private",
        reviewed: false,
        reason: "Enthält vertrauliche Angaben.",
      });
      let reads = 0;
      observeFileReads((path) => {
        if (path === RELATED && ++reads === 2) {
          notes.seed(SOURCE_PATH, {
            ...frontmatter,
            classification_history: [...history, privateEvent],
          });
        }
      });
      const result = yield* Effect.result(copyMessageBundleAttachments(bundle, review));
      assert.isAtLeast(reads, 2);
      assert.isTrue(Result.isFailure(result));
      assert.deepStrictEqual(clipboard.writes(), []);
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "only offers current drafts and limits preview to the selected community and recipient",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const options = yield* outboxCandidates;
        assert.deepStrictEqual(options.map(({ id }) => id).toSorted(), [5, 6, 7, 8].map(draftId));
        const preview = yield* previewMessageBundle(request);
        assert.deepStrictEqual(
          preview.items.map(({ id }) => id),
          [...request.draftIds],
        );
        assert.deepStrictEqual(
          preview.attachments.map(({ path }) => path),
          [RELATED],
        );
        assert.strictEqual(preview.text, ORDERED + "\n\nKind regards\nBeirat\nVorsitz");
        assert.deepInclude(preview.profile, {
          closing_de: "Mit freundlichen Grüßen",
          closing_en: ENGLISH_CLOSING,
        });
        const across = yield* Effect.flip(
          previewMessageBundle({ ...request, draftIds: [draftId(5), draftId(7)] }),
        );
        const wrongRecipient = yield* Effect.flip(
          previewMessageBundle({ ...request, draftIds: [draftId(5), draftId(8)] }),
        );
        assert.strictEqual(across._tag, "InvalidMessageBundleError");
        assert.strictEqual(wrongRecipient._tag, "InvalidMessageBundleError");
      }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect(
    "stores and copies the chosen bundle and attachment list without altering draft records",
    () => {
      const { layer, clipboard } = fixture({ reviewedOriginal: true });
      return Effect.gen(function* () {
        yield* ready;
        const before = yield* stored(draftPath(5));
        const preview = yield* previewMessageBundle(request);
        const first = yield* createMessageBundle(preview, [RELATED]);
        const again = yield* createMessageBundle(preview, [RELATED]);
        assert.deepStrictEqual(again, first);
        assert.deepInclude(first.frontmatter, {
          schema: "weg-manager.message-bundle/v1",
          title: request.occasion,
          community_id: AW,
          recipient_id: MANAGER,
          draft_ids: request.draftIds,
          matter_ids: [matterId(5), matterId(6)],
          attachment_paths: [RELATED],
          board_name: "Beirat",
          board_role: "Vorsitz",
          closing_de: "Mit freundlichen Grüßen",
          closing_en: ENGLISH_CLOSING,
          language: "en",
        });
        yield* rebuildNoteIndex;
        const bundle = (yield* messageBundleList).records[0];
        assert.isDefined(bundle);
        yield* NoteStore.use((store) =>
          store.update(COMMUNITY, () =>
            Result.succeed({
              set: { closing_en: "Best regards" },
            }),
          ),
        );
        assert.strictEqual(
          yield* copyMessageBundle(bundle, { text: preview.text, attachmentPaths: [RELATED] }),
          preview.text,
        );
        assert.strictEqual(
          yield* copyMessageBundleAttachments(bundle, {
            text: preview.text,
            attachmentPaths: [RELATED],
          }),
          "Angebot.pdf",
        );
        assert.deepStrictEqual(clipboard.writes(), [preview.text, "Angebot.pdf"]);
        assert.deepStrictEqual(yield* stored(draftPath(5)), before);
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect("rejects an unapproved attachment and a draft changed after preview", () =>
    Effect.gen(function* () {
      yield* ready;
      const preview = yield* previewMessageBundle(request);
      const attachmentErr = yield* Effect.flip(createMessageBundle(preview, [OTHER_SCOPE]));
      assert.strictEqual(attachmentErr._tag, "InvalidMessageBundleError");
      const store = yield* NoteStore;
      yield* store.update(
        draftPath(5),
        () => Result.succeed({}),
        () => "Extern geändert.",
      );
      const stale = yield* Effect.flip(createMessageBundle(preview, []));
      assert.strictEqual(stale._tag, "InvalidMessageBundleError");
      assert.lengthOf((yield* messageBundleList).records, 0);
    }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect("rechecks the actual source links and closing before creating the approved note", () =>
    Effect.gen(function* () {
      yield* ready;
      const preview = yield* previewMessageBundle(request);
      const store = yield* NoteStore;
      yield* store.update(SOURCE_PATH, () => Result.succeed({ set: { files: ["[[Fehlt.pdf]]"] } }));
      const staleAttachments = yield* Effect.flip(createMessageBundle(preview, [RELATED]));
      assert.strictEqual(staleAttachments._tag, "InvalidMessageBundleError");

      const latest = yield* previewMessageBundle(request);
      assert.deepStrictEqual(latest.attachments, []);
      yield* store.update(COMMUNITY, () => Result.succeed({ set: { closing_en: "Best regards" } }));
      const changed = yield* Effect.flip(createMessageBundle(latest, []));
      assert.strictEqual(changed._tag, "InvalidMessageBundleError");
    }).pipe(Effect.provide(fixture().layer)),
  );
  it.effect(
    "does not hand off after reopening the decision or losing permission for the recipient",
    () => {
      const { layer, clipboard } = fixture();
      return Effect.gen(function* () {
        const { preview, bundle } = yield* savedFixture;
        const store = yield* NoteStore;
        yield* store.update(decisionPath(5), () => Result.succeed({ set: { status: "open" } }));
        const reopened = yield* Effect.flip(
          copyMessageBundle(bundle, { text: preview.text, attachmentPaths: [RELATED] }),
        );
        assert.strictEqual(reopened._tag, "InvalidMessageBundleError");
        yield* store.update(decisionPath(5), () => Result.succeed({ set: { status: "decided" } }));
        yield* store.update("WEG Manager/Kontakte/Verwaltung.md", () =>
          Result.succeed({ set: { private: true } }),
        );
        const privateRecipient = yield* Effect.flip(
          copyMessageBundleAttachments(bundle, { text: preview.text, attachmentPaths: [RELATED] }),
        );
        assert.strictEqual(privateRecipient._tag, "InvalidMessageBundleError");
        assert.deepStrictEqual(clipboard.writes(), []);
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect(
    "refuses to copy a saved bundle when approved contents or original links changed",
    () => {
      const { layer, clipboard } = fixture();
      return Effect.gen(function* () {
        const { preview, note, bundle } = yield* savedFixture;
        const store = yield* NoteStore;
        yield* store.update(
          note.path,
          () => Result.succeed({}),
          () => "Nicht geprüft",
        );
        const staleSave = yield* Effect.flip(createMessageBundle(preview, [RELATED]));
        assert.strictEqual(staleSave._tag, "InvalidMessageBundleError");
        const staleText = yield* Effect.flip(
          copyMessageBundle(bundle, { text: preview.text, attachmentPaths: [RELATED] }),
        );
        assert.strictEqual(staleText._tag, "InvalidMessageBundleError");
        yield* store.update(SOURCE_PATH, () => Result.succeed({ set: { files: [] } }));
        const missingAttachment = yield* Effect.flip(
          copyMessageBundleAttachments(bundle, {
            text: "Nicht geprüft",
            attachmentPaths: [RELATED],
          }),
        );
        assert.strictEqual(missingAttachment._tag, "InvalidMessageBundleError");
        assert.deepStrictEqual(clipboard.writes(), []);
      }).pipe(Effect.provide(layer));
    },
  );
  it.effect(
    "rejects altered bundle provenance even if its text, paths and scope stay fixed",
    () => {
      const { layer, clipboard } = fixture();
      return Effect.gen(function* () {
        const { preview, note, bundle } = yield* savedFixture;
        yield* NoteStore.use((store) =>
          store.update(note.path, () =>
            Result.succeed({
              set: {
                draft_ids: request.draftIds.toReversed(),
                matter_ids: [matterId(6), matterId(5)],
              },
            }),
          ),
        );
        const changed = yield* Effect.flip(
          copyMessageBundle(bundle, {
            text: preview.text,
            attachmentPaths: [RELATED],
          }),
        );
        assert.strictEqual(changed._tag, "InvalidMessageBundleError");
        assert.deepStrictEqual(clipboard.writes(), []);
      }).pipe(Effect.provide(layer));
    },
  );
});

import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { NoteStore, rebuildNoteIndex } from "../../../../src/application/notes";
import {
  copyMessageBundle,
  createOwnerInformation,
  dispatchCorrectionList,
  dispatchList,
  messageBundleList,
  ownerInformationList,
  previewBundleDispatch,
  previewOwnerDispatch,
  readOwnerInformation,
  recordDispatch,
  recordDispatchCorrection,
  reviewOwnerInformation,
} from "../../../../src/application/outbox";
import { testAdapters } from "../../../support/adapters";
import {
  AW,
  FOLDER,
  MANAGER,
  communityNote,
  contactNote,
  matterId,
  matterNote,
  ready,
  stored,
} from "../../../support/matters/fixture";

const NOW = "2026-11-29";
const CONFIRMED = "2026-11-29T12:00:00.000Z";
const MATTER_PATH = FOLDER + "/Vorgang.md";
const CARD = "decision-card-00000000-0000-4000-8000-000000000001";
const DRAFT = "message-draft-00000000-0000-4000-8000-000000000001";
const TEXT = "Eine Rückfrage.\n\nBitte schriftlich beantworten.";
const sourceId = (n: number) => "message-bundle-00000000-0000-4000-8000-00000000000" + String(n);

const fixture = ({ hidden = false }: { readonly hidden?: boolean } = {}) => {
  const { adapters, notes, clipboard } = testAdapters({ today: NOW });
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101));
  notes.seed("WEG Manager/Kontakte/Verwaltung.md", contactNote(201, AW, { id: MANAGER }));
  notes.seed(MATTER_PATH, matterNote(5));
  notes.seed(FOLDER + "/Zweiter Vorgang.md", matterNote(6));
  const matter_ids = [matterId(5), matterId(6)];
  notes.seed("WEG Manager/Entscheidungskarten/Rückfrage.md", {
    schema: "weg-manager.decision-card/v1",
    id: CARD,
    community_id: AW,
    matter_ids,
    title: "Rückfrage",
    status: "decided",
    choice: "option_1",
    option_1_label: "Nachfragen",
    option_1_consequences: "Information einholen",
    decided_at: CONFIRMED,
  });
  notes.seed(
    "WEG Manager/Nachrichtenentwürfe/Rückfrage.md",
    {
      schema: "weg-manager.message-draft/v1",
      id: DRAFT,
      community_id: AW,
      matter_ids,
      title: "Rückfrage",
      recipient_ids: [MANAGER],
      decision_card_id: CARD,
      decision_choice: "option_1",
      decision_confirmed_at: CONFIRMED,
    },
    TEXT,
  );
  for (const n of [1, 2, 3]) {
    notes.seed(
      "WEG Manager/Nachrichtenbündel/Entwurf " + String(n) + ".md",
      {
        schema: "weg-manager.message-bundle/v1",
        id: sourceId(n),
        community_id: AW,
        title: "Entwurf " + String(n),
        recipient_id: MANAGER,
        draft_ids: [DRAFT],
        matter_ids,
        language: "de",
      },
      TEXT,
    );
  }
  let hide = hidden;
  const store = Layer.effect(
    NoteStore,
    Effect.map(NoteStore, (source) =>
      NoteStore.of({
        ...source,
        list: Effect.map(source.list, (rows) =>
          hide
            ? rows.filter((row) => row.frontmatter["schema"] !== "weg-manager.dispatch/v1")
            : rows,
        ),
      }),
    ),
  ).pipe(Layer.provide(notes.layer));
  return {
    layer: appServicesLayer(
      { ...adapters, noteStore: store },
      { language: "de", developmentMode: false },
    ),
    clipboard,
    expose: () => {
      hide = false;
    },
  };
};

const bundleReady = Effect.gen(function* () {
  yield* ready;
  const { records } = yield* messageBundleList;
  assert.lengthOf(records, 3);
  const bundle = records[0];
  assert.isDefined(bundle);
  return bundle;
});

const review = { text: TEXT, attachmentPaths: [] };
const receiptInput = {
  sentOn: NOW,
  channel: "phone",
  recipientConfirmed: true,
  recipientLabel: "",
  languages: [],
  messageRef: "ABC-123",
  note: "Lokal vermerkt.",
};

const ownerInput = {
  title: "Stand der Prüfung",
  community_id: AW,
  matter_ids: [matterId(5)],
  attachment_paths: [],
  facts: "Prüfung läuft",
  deadlines: "",
  actions: "",
  text_de: "Die Prüfung läuft.",
  text_en: "The review is ongoing.",
};

const bothOwnerReviews = Effect.gen(function* () {
  yield* ready;
  yield* createOwnerInformation(ownerInput);
  yield* rebuildNoteIndex;
  const owner = (yield* ownerInformationList).records[0];
  assert.isDefined(owner);
  const preview = yield* readOwnerInformation(owner);
  yield* reviewOwnerInformation(owner, "de", preview);
  const approved = yield* reviewOwnerInformation(owner, "en", preview);
  return { owner, approved };
});

describe("recording actual manual dispatch (PBI-20)", () => {
  it.effect(
    "keeps copy-only separate and records exactly the one explicitly confirmed receipt among three drafts",
    () => {
      const { layer, clipboard } = fixture();
      return Effect.gen(function* () {
        const bundle = yield* bundleReady;
        const before = yield* stored(bundle.path);
        const beforeMatter = yield* stored(MATTER_PATH);
        yield* copyMessageBundle(bundle, review);
        assert.lengthOf((yield* dispatchList).records, 0);
        const event = yield* previewBundleDispatch(bundle, review);
        assert.strictEqual(event.defaultDate, NOW);
        const saved = yield* recordDispatch(event, receiptInput);
        assert.deepInclude(saved.frontmatter, {
          schema: "weg-manager.dispatch/v1",
          community_id: AW,
          message_bundle_id: bundle.id,
          matter_ids: [matterId(5), matterId(6)],
          sent_on: NOW,
          channel: "phone",
          recipient_id: MANAGER,
          text: TEXT,
          message_ref: "ABC-123",
          note: "Lokal vermerkt.",
        });
        assert.isUndefined(saved.frontmatter["text_en"]);
        assert.isUndefined(saved.frontmatter["delivery"]);
        assert.deepStrictEqual(clipboard.writes(), [TEXT]);
        yield* rebuildNoteIndex;
        assert.lengthOf((yield* messageBundleList).records, 3);
        assert.lengthOf((yield* dispatchList).records, 1);
        assert.deepStrictEqual(yield* stored(bundle.path), before);
        assert.deepStrictEqual(yield* stored(MATTER_PATH), beforeMatter);
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect(
    "replays one confirmation without duplicating and only resends when explicitly linked",
    () => {
      const { layer, expose } = fixture({ hidden: true });
      return Effect.gen(function* () {
        const bundle = yield* bundleReady;
        const first = yield* previewBundleDispatch(bundle, review);
        const competing = yield* previewBundleDispatch(bundle, review);
        const receipt = yield* recordDispatch(first, receiptInput);
        const [replayed, duplicate] = yield* Effect.all(
          [
            recordDispatch(first, receiptInput),
            Effect.flip(recordDispatch(competing, receiptInput)),
          ],
          { concurrency: 2 },
        );
        assert.deepStrictEqual(replayed, receipt);
        assert.deepInclude(duplicate, { _tag: "InvalidDispatchError", reason: "duplicate" });
        const changedReplay = yield* Effect.flip(
          recordDispatch(first, { ...receiptInput, channel: "mail" }),
        );
        assert.deepInclude(changedReplay, { _tag: "InvalidDispatchError", reason: "stale" });
        assert.deepStrictEqual(yield* stored(receipt.path), receipt);
        const moved = yield* NoteStore.use((store) =>
          store.rename(receipt.path, "Verschobener Beleg"),
        );
        expose();
        const afterMove = yield* recordDispatch(first, receiptInput);
        assert.strictEqual(afterMove.path, moved.path);
        assert.deepStrictEqual(afterMove.frontmatter, receipt.frontmatter);
        yield* rebuildNoteIndex;
        const previous = (yield* dispatchList).records[0];
        assert.isDefined(previous);
        const resend = yield* previewBundleDispatch(bundle, review, previous);
        const next = yield* recordDispatch(resend, { ...receiptInput, channel: "mail" });
        assert.notStrictEqual(next.frontmatter["id"], previous.id);
        assert.strictEqual(next.frontmatter["resend_of_id"], previous.id);
        const blankCorrection = yield* Effect.flip(recordDispatchCorrection(previous, " \t\n "));
        assert.deepInclude(blankCorrection, {
          _tag: "InvalidDispatchError",
          reason: "field",
          issues: [{ key: "remark", code: "correction.required" }],
        });
        const correction = yield* recordDispatchCorrection(
          previous,
          "  Korrektur des lokalen Vermerks. \n",
        );
        assert.deepInclude(correction.frontmatter, {
          schema: "weg-manager.dispatch-correction/v1",
          dispatch_id: previous.id,
          community_id: AW,
          corrected_on: NOW,
          remark: "Korrektur des lokalen Vermerks.",
        });
        yield* rebuildNoteIndex;
        assert.lengthOf((yield* dispatchList).records, 2);
        assert.lengthOf((yield* dispatchCorrectionList).records, 1);
        assert.deepStrictEqual((yield* stored(moved.path)).frontmatter, receipt.frontmatter);
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect("refuses changed live source contents even while the metadata index lags", () =>
    Effect.gen(function* () {
      const bundle = yield* bundleReady;
      const event = yield* previewBundleDispatch(bundle, review);
      yield* NoteStore.use((store) =>
        store.update(
          bundle.path,
          () => Result.succeed({}),
          () => "Ein anderer Wortlaut.",
        ),
      );
      const stale = yield* Effect.flip(recordDispatch(event, receiptInput));
      assert.deepInclude(stale, { reason: "stale" });
      assert.lengthOf((yield* dispatchList).records, 0);
    }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect(
    "records only selected owner languages, and a resend may confirm both exact texts",
    () => {
      const { layer, clipboard } = fixture();
      return Effect.gen(function* () {
        const { owner, approved } = yield* bothOwnerReviews;
        const first = yield* previewOwnerDispatch(owner, approved);
        const fields = {
          ...receiptInput,
          recipientConfirmed: false,
          recipientLabel: "Hausverteiler",
          languages: ["en"],
        };
        const saved = yield* recordDispatch(first, fields);
        assert.deepInclude(saved.frontmatter, {
          text_en: ownerInput.text_en,
          owner_information_id: owner.id,
          recipient_label: "Hausverteiler",
        });
        assert.isUndefined(saved.frontmatter["text_de"]);
        assert.isUndefined(saved.frontmatter["recipient_id"]);
        yield* rebuildNoteIndex;
        const previous = (yield* dispatchList).records[0];
        assert.isDefined(previous);
        const retry = yield* previewOwnerDispatch(owner, approved, previous);
        const both = yield* recordDispatch(retry, { ...fields, languages: ["de", "en"] });
        assert.deepInclude(both.frontmatter, {
          text_de: ownerInput.text_de,
          text_en: ownerInput.text_en,
          resend_of_id: previous.id,
        });
        assert.deepStrictEqual(clipboard.writes(), []);
      }).pipe(Effect.provide(layer));
    },
  );
  it.effect(
    "does not reappend an unresolved receipt after its former path disappears during cache lag",
    () =>
      Effect.gen(function* () {
        const bundle = yield* bundleReady;
        const event = yield* previewBundleDispatch(bundle, review);
        const first = yield* recordDispatch(event, receiptInput);
        yield* NoteStore.use((store) => store.trash(first.path));
        const replay = yield* Effect.flip(recordDispatch(event, receiptInput));
        const other = yield* previewBundleDispatch(bundle, review);
        const uncertain = yield* Effect.flip(recordDispatch(other, receiptInput));
        assert.deepInclude(replay, { _tag: "InvalidDispatchError", reason: "stale" });
        assert.deepInclude(uncertain, { _tag: "InvalidDispatchError", reason: "stale" });
      }).pipe(Effect.provide(fixture({ hidden: true }).layer)),
  );

  it.effect("refuses invalid event IDs and prevents attaching a repeat to a different draft", () =>
    Effect.gen(function* () {
      const bundle = yield* bundleReady;
      const primary = yield* previewBundleDispatch(bundle, review);
      const invalidId = yield* Effect.flip(
        recordDispatch({ ...primary, id: "ungueltig" }, receiptInput),
      );
      assert.deepInclude(invalidId, { _tag: "InvalidDispatchError", reason: "scope" });

      yield* recordDispatch(primary, receiptInput);
      yield* rebuildNoteIndex;
      const other = (yield* messageBundleList).records[1];
      assert.isDefined(other);
      const prior = (yield* dispatchList).records[0];
      assert.isDefined(prior);
      const unrelated = yield* Effect.flip(previewBundleDispatch(other, review, prior));
      assert.deepInclude(unrelated, { _tag: "InvalidDispatchError", reason: "scope" });
      const otherEvent = yield* previewBundleDispatch(other, review);
      const wrongSource = yield* Effect.flip(
        recordDispatch({ ...otherEvent, resendOfId: primary.id }, receiptInput),
      );
      assert.deepInclude(wrongSource, { _tag: "InvalidDispatchError", reason: "scope" });

      const alteredPreview = yield* Effect.flip(
        recordDispatch({ ...otherEvent, title: "Ungeprüfter Titel" }, receiptInput),
      );
      assert.deepInclude(alteredPreview, { _tag: "InvalidDispatchError", reason: "stale" });

      const saved = yield* recordDispatch(otherEvent, receiptInput);
      assert.strictEqual(saved.frontmatter["message_bundle_id"], other.id);
      assert.isUndefined(saved.frontmatter["resend_of_id"]);
    }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect("refuses to reuse a receipt with a newly malformed optional property", () =>
    Effect.gen(function* () {
      const bundle = yield* bundleReady;
      const event = yield* previewBundleDispatch(bundle, review);
      const receipt = yield* recordDispatch(event, receiptInput);
      yield* NoteStore.use((store) =>
        store.update(receipt.path, () => Result.succeed({ set: { attachment_paths: 42 } })),
      );

      const rejected = yield* Effect.flip(recordDispatch(event, receiptInput));
      assert.deepInclude(rejected, { _tag: "InvalidDispatchError", reason: "stale" });
    }).pipe(Effect.provide(fixture().layer)),
  );
});

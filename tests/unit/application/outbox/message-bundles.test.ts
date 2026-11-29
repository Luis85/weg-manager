import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { NoteStore, rebuildNoteIndex } from "../../../../src/application/notes";
import {
  copyMessageBundle,
  copyMessageBundleAttachments,
  createMessageBundle,
  messageBundleList,
  outboxCandidates,
  previewMessageBundle,
} from "../../../../src/application/outbox";
import { testAdapters } from "../../../support/adapters";
import {
  AW,
  FOLDER,
  MANAGER,
  communityId,
  communityNote,
  contactId,
  contactNote,
  matterId,
  matterNote,
  ready,
  stored,
} from "../../../support/matters/fixture";

const COMMUNITY = "WEG Manager/Gemeinschaften/A.md";
const ENGLISH_CLOSING = "Kind regards";
const RELATED = "WEG Manager/Quellen/AW/Angebot.pdf";
const OTHER_SCOPE = "WEG Manager/Quellen/TG/Plan.pdf";
const INTERNAL = "WEG Manager/Datensatz.md";
const OTHER_MATTER = "WEG Manager/Quellen/AW/Notiz.png";
const ORDERED = "Bitte um Rückmeldung zum ersten Vorgang.\n\nBitte um das zweite Angebot.";
const TG = communityId(102);
const OTHER_RECIPIENT = contactId(202);
const WHEN = "2026-11-29T12:00:00.000Z";
const SOURCE_PATH = "WEG Manager/Quellen/Angebot.md";
const draftId = (n: number) =>
  `message-draft-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const decisionId = (n: number) =>
  `decision-card-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const draftPath = (n: number) => "WEG Manager/Nachrichtenentwürfe/Entwurf " + String(n) + ".md";
const decisionPath = (n: number) => "WEG Manager/Entscheidungskarten/Karte " + String(n) + ".md";

const source = (n: number, community_id: string, matter: number, links: readonly string[]) => ({
  schema: "weg-manager.source/v1",
  id: "source-00000000-0000-4000-8000-00000000000" + String(n),
  subject: "Quelle " + String(n),
  kind: "document",
  origin: "Ablage",
  community_id,
  matter_ids: [matterId(matter)],
  files: links,
});

const fixture = () => {
  const { adapters, clipboard, notes, files } = testAdapters();
  notes.seed(
    COMMUNITY,
    communityNote(101, {
      board_name: "Beirat",
      board_role: "Vorsitz",
      closing_de: "Mit freundlichen Grüßen",
      closing_en: ENGLISH_CLOSING,
    }),
  );
  notes.seed(
    "WEG Manager/Gemeinschaften/B.md",
    communityNote(102, { name: "Garage", short_code: "TG", color: "blue" }),
  );
  notes.seed(
    "WEG Manager/Kontakte/Verwaltung.md",
    contactNote(201, AW, {
      roles: [AW + ":manager", TG + ":manager"],
      language: "de+en",
    }),
  );
  notes.seed("WEG Manager/Kontakte/Mitglied.md", contactNote(202, AW));
  for (const n of [5, 6, 7, 8, 9]) {
    const community_id = n === 7 ? TG : AW;
    const recipient = n === 8 ? OTHER_RECIPIENT : MANAGER;
    notes.seed(FOLDER + "/Vorgang " + String(n) + ".md", matterNote(n, { community_id }));
    notes.seed(decisionPath(n), {
      schema: "weg-manager.decision-card/v1",
      id: decisionId(n),
      community_id,
      matter_ids: [matterId(n)],
      title: "Bestätigung " + String(n),
      status: n === 9 ? "open" : "decided",
      choice: "option_1",
      option_1_label: "Nachfragen",
      option_1_consequences: "Information kommt hinzu.",
      decided_at: WHEN,
    });
    const body =
      n === 5 ? "Bitte um Rückmeldung zum ersten Vorgang." : "Bitte um das zweite Angebot.";
    notes.seed(
      draftPath(n),
      {
        schema: "weg-manager.message-draft/v1",
        id: draftId(n),
        title: "Entwurf " + String(n),
        community_id,
        recipient_ids: [recipient],
        decision_card_id: decisionId(n),
        decision_choice: "option_1",
        decision_confirmed_at: WHEN,
        matter_ids: [matterId(n)],
      },
      body,
    );
  }
  notes.seed(
    SOURCE_PATH,
    source(1, AW, 5, ["[[Angebot.pdf]]", "[[Fehlt.pdf]]", "[[Plan.pdf]]", "[[" + INTERNAL + "]]"]),
  );
  notes.seed("WEG Manager/Quellen/Garage.md", source(2, TG, 7, ["[[" + OTHER_SCOPE + "]]"]));
  notes.seed("WEG Manager/Quellen/Anderes.md", source(3, AW, 8, ["[[" + OTHER_MATTER + "]]"]));
  for (const path of [RELATED, OTHER_SCOPE, OTHER_MATTER, INTERNAL]) files.seed(path);
  return {
    layer: appServicesLayer(adapters, { language: "de", developmentMode: false }),
    clipboard,
  };
};

const request = {
  communityId: AW,
  recipientId: MANAGER,
  occasion: "Unterlagen zur Prüfung",
  draftIds: [draftId(5), draftId(6)],
  language: "en",
} as const;

const savedFixture = Effect.gen(function* () {
  yield* ready;
  const preview = yield* previewMessageBundle(request);
  const note = yield* createMessageBundle(preview, [RELATED]);
  yield* rebuildNoteIndex;
  const bundle = (yield* messageBundleList).records[0];
  assert.isDefined(bundle);
  return { preview, note, bundle };
});

describe("community and occasion message bundles (PBI-18)", () => {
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
      const { layer, clipboard } = fixture();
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

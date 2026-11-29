import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { NoteStore, rebuildNoteIndex } from "../../../../src/application/notes";
import {
  copyOwnerInformation,
  createOwnerInformation,
  openOwnerInformationAttachment,
  ownerInformationAttachments,
  ownerInformationList,
  readOwnerInformation,
  reviewOwnerInformation,
  updateOwnerInformation,
} from "../../../../src/application/outbox";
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

const OTHER_COMMUNITY = communityId(102);
const ORIGINAL = "WEG Manager/Quellen/AW/Angebot.pdf";
const FOREIGN = "WEG Manager/Quellen/TG/Plan.pdf";
const DEUTSCH = "Die Abnahme ist für Dezember vorgesehen.";
const ENGLISH = "Acceptance is planned for December.";

const input = {
  title: "Stand der Abnahme",
  community_id: AW,
  matter_ids: [matterId(5)],
  attachment_paths: [ORIGINAL],
  facts: "Der Termin ist noch offen.",
  deadlines: "Bis Dezember",
  actions: "Termin abstimmen",
  text_de: DEUTSCH,
  text_en: ENGLISH,
} as const;

const fixture = () => {
  const { adapters, clipboard, notes, files } = testAdapters();
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101));
  notes.seed(
    "WEG Manager/Gemeinschaften/B.md",
    communityNote(102, {
      name: "Garage",
      short_code: "TG",
      color: "blue",
    }),
  );
  notes.seed(FOLDER + "/Vorgang.md", matterNote(5));
  notes.seed(FOLDER + "/Anderer Vorgang.md", matterNote(6, { community_id: OTHER_COMMUNITY }));
  notes.seed("WEG Manager/Quellen/Vorgang.md", {
    schema: "weg-manager.source/v1",
    id: "source-00000000-0000-4000-8000-000000000001",
    community_id: AW,
    matter_ids: [matterId(5)],
    subject: "Angebot",
    kind: "document",
    origin: "Ablage",
    files: ["[[Angebot.pdf]]", "[[Plan.pdf]]"],
  });
  notes.seed("WEG Manager/Quellen/Garage.md", {
    schema: "weg-manager.source/v1",
    id: "source-00000000-0000-4000-8000-000000000002",
    community_id: OTHER_COMMUNITY,
    matter_ids: [matterId(6)],
    subject: "Plan",
    kind: "document",
    origin: "Ablage",
    files: ["[[" + FOREIGN + "]]"],
  });
  files.seed(ORIGINAL, new Uint8Array([10, 20]));
  files.seed(FOREIGN);
  return {
    layer: appServicesLayer(adapters, { language: "de", developmentMode: false }),
    clipboard,
    files,
  };
};

const saveWith = (content: Parameters<typeof createOwnerInformation>[0]) =>
  Effect.gen(function* () {
    yield* ready;
    const note = yield* createOwnerInformation(content);
    yield* rebuildNoteIndex;
    const owner = (yield* ownerInformationList).records[0];
    assert.isDefined(owner);
    const preview = yield* readOwnerInformation(owner);
    return { note, owner, preview };
  });

const saved = saveWith(input);

const approved = Effect.gen(function* () {
  const { note, owner, preview } = yield* saved;
  yield* Effect.all(
    [reviewOwnerInformation(owner, "de", preview), reviewOwnerInformation(owner, "en", preview)],
    { concurrency: 2 },
  );
  const both = yield* readOwnerInformation(owner);
  assert.deepStrictEqual(both.approvals, { de: true, en: true });
  assert.match(both.fingerprint, /^[0-9a-f]{64}$/);
  return { note, owner, preview: both };
});

describe("reviewing bilingual information for a community's owners", () => {
  it.effect(
    "keeps common facts with both texts and requires two explicit approvals for handoff",
    () => {
      const { layer, clipboard } = fixture();
      return Effect.gen(function* () {
        const { note, owner, preview } = yield* saved;
        assert.deepInclude(note.frontmatter, {
          schema: "weg-manager.owner-information/v1",
          community_id: AW,
          facts: input.facts,
          deadlines: input.deadlines,
          actions: input.actions,
          text_de: DEUTSCH,
          text_en: ENGLISH,
        });
        assert.isUndefined(note.frontmatter["recipient_id"]);
        assert.isUndefined(note.frontmatter["recipient_ids"]);
        const one = yield* reviewOwnerInformation(owner, "de", preview);
        assert.deepStrictEqual(one.approvals, { de: true, en: false });
        const denied = yield* Effect.flip(copyOwnerInformation(owner, "de", one));
        assert.deepInclude(denied, { _tag: "InvalidOwnerInformationError", reason: "unreviewed" });
        yield* reviewOwnerInformation(owner, "en", preview);
        const both = yield* readOwnerInformation(owner);
        assert.deepStrictEqual(both.approvals, { de: true, en: true });
        assert.strictEqual(yield* copyOwnerInformation(owner, "de", both), DEUTSCH);
        assert.strictEqual(yield* copyOwnerInformation(owner, "en", both), ENGLISH);
        assert.deepStrictEqual(clipboard.writes(), [DEUTSCH, ENGLISH]);
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect("preserves independent concurrent approvals and clears both on a meaningful edit", () =>
    Effect.gen(function* () {
      const { note, owner, preview } = yield* approved;
      yield* updateOwnerInformation(owner, { ...preview.content, title: " " + input.title + " " });
      assert.deepStrictEqual((yield* readOwnerInformation(owner)).approvals, {
        de: true,
        en: true,
      });
      yield* updateOwnerInformation(owner, { ...preview.content, facts: "Der Termin steht fest." });
      const actual = (yield* stored(note.path)).frontmatter;
      assert.isUndefined(actual["review_de"]);
      assert.isUndefined(actual["review_en"]);
      assert.deepStrictEqual((yield* readOwnerInformation(owner)).approvals, {
        de: false,
        en: false,
      });
    }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect(
    "detects unreviewed external text changes even with unchanged stored proof strings",
    () => {
      const { layer, clipboard } = fixture();
      return Effect.gen(function* () {
        const { note, owner, preview } = yield* approved;
        yield* NoteStore.use((store) =>
          store.update(note.path, () =>
            Result.succeed({
              set: { text_en: "A different deadline was set." },
            }),
          ),
        );
        const actual = yield* readOwnerInformation(owner);
        assert.deepStrictEqual(actual.approvals, { de: false, en: false });
        const rejected = yield* Effect.flip(copyOwnerInformation(owner, "de", preview));
        const staleApproval = yield* Effect.flip(reviewOwnerInformation(owner, "de", preview));
        assert.deepInclude(rejected, { _tag: "InvalidOwnerInformationError", reason: "stale" });
        assert.deepInclude(staleApproval, {
          _tag: "InvalidOwnerInformationError",
          reason: "stale",
        });
        assert.deepStrictEqual(clipboard.writes(), []);
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect(
    "limits originals to the current community and invalidates a replaced file at the same path",
    () => {
      const { layer, clipboard, files } = fixture();
      return Effect.gen(function* () {
        const { owner, preview } = yield* approved;
        const options = yield* ownerInformationAttachments(AW, input.matter_ids);
        assert.deepStrictEqual(
          options.map(({ path }) => path),
          [ORIGINAL],
        );
        const foreign = yield* Effect.flip(
          updateOwnerInformation(owner, { ...input, attachment_paths: [FOREIGN] }),
        );
        const reassigned = yield* Effect.flip(
          updateOwnerInformation(owner, { ...input, community_id: OTHER_COMMUNITY }),
        );
        assert.deepInclude(foreign, { _tag: "InvalidOwnerInformationError", reason: "attachment" });
        assert.deepInclude(reassigned, { _tag: "InvalidOwnerInformationError", reason: "scope" });
        yield* openOwnerInformationAttachment(owner, ORIGINAL, preview);
        const unselected = yield* Effect.flip(
          openOwnerInformationAttachment(owner, FOREIGN, preview),
        );
        assert.deepInclude(unselected, {
          _tag: "InvalidOwnerInformationError",
          reason: "attachment",
        });
        assert.deepStrictEqual(files.opened(), [ORIGINAL]);
        files.seed(ORIGINAL, new Uint8Array([10, 21]));
        assert.deepStrictEqual((yield* readOwnerInformation(owner)).approvals, {
          de: false,
          en: false,
        });
        const replaced = yield* Effect.flip(copyOwnerInformation(owner, "en", preview));
        assert.deepInclude(replaced, { _tag: "InvalidOwnerInformationError", reason: "stale" });
        assert.deepStrictEqual(clipboard.writes(), []);
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect("does not approve two authored versions without a common factual basis", () =>
    Effect.gen(function* () {
      const { owner, preview } = yield* saved;
      yield* updateOwnerInformation(owner, {
        ...preview.content,
        facts: "",
        deadlines: "",
        actions: "",
      });
      const incomplete = yield* readOwnerInformation(owner);
      const rejected = yield* Effect.flip(reviewOwnerInformation(owner, "de", incomplete));
      assert.deepInclude(rejected, { _tag: "InvalidOwnerInformationError", reason: "incomplete" });
    }).pipe(Effect.provide(fixture().layer)),
  );
  it.effect("does not let malformed authored fields inherit existing approvals", () => {
    const { layer, clipboard } = fixture();
    return Effect.gen(function* () {
      const { note, owner, preview } = yield* saveWith({ ...input, attachment_paths: [] });
      yield* reviewOwnerInformation(owner, "de", preview);
      const both = yield* reviewOwnerInformation(owner, "en", preview);
      assert.deepStrictEqual(both.approvals, { de: true, en: true });
      yield* NoteStore.use((store) =>
        store.update(note.path, () =>
          Result.succeed({
            set: { attachment_paths: FOREIGN },
          }),
        ),
      );
      assert.deepStrictEqual((yield* readOwnerInformation(owner)).approvals, {
        de: false,
        en: false,
      });
      const rejected = yield* Effect.flip(copyOwnerInformation(owner, "en", both));
      assert.deepInclude(rejected, { _tag: "InvalidOwnerInformationError", reason: "field" });
      const olderForm = yield* Effect.flip(updateOwnerInformation(owner, both.content));
      assert.deepInclude(olderForm, { _tag: "InvalidOwnerInformationError", reason: "stale" });
      assert.strictEqual((yield* stored(note.path)).frontmatter["attachment_paths"], FOREIGN);
      yield* rebuildNoteIndex;
      const broken = (yield* ownerInformationList).records[0];
      assert.isDefined(broken);
      const repaired = yield* updateOwnerInformation(broken, both.content);
      assert.isUndefined(repaired.frontmatter["attachment_paths"]);
      assert.isUndefined(repaired.frontmatter["review_de"]);
      assert.isUndefined(repaired.frontmatter["review_en"]);
      assert.deepStrictEqual(clipboard.writes(), []);
    }).pipe(Effect.provide(layer));
  });
});

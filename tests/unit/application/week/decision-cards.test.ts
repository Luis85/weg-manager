import { assert, describe, it } from "@effect/vitest";
import { Effect, Exit, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { matterList } from "../../../../src/application/matters";
import { NoteStore, rebuildNoteIndex, type Frontmatter } from "../../../../src/application/notes";
import {
  createDecisionCard,
  decisionCardInitial,
  findDecisionCard,
  updateDecisionCard,
} from "../../../../src/application/week";
import { formInput } from "../../../../src/domain/notes";
import { decisionCardType } from "../../../../src/domain/week";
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

const SOURCE = "source-00000000-0000-4000-8000-000000000031";

const fixture = (saved?: Frontmatter, extra: Readonly<Record<string, Frontmatter>> = {}) => {
  const { adapters, notes } = testAdapters();
  notes.seed("WEG Manager/Gemeinschaften/Ahornweg.md", communityNote(101));
  notes.seed("WEG Manager/Kontakte/Verwaltung.md", contactNote(201, AW, { id: MANAGER }));
  notes.seed(`${FOLDER}/A.md`, matterNote(5));
  notes.seed("WEG Manager/Quellen/Nachricht.md", {
    schema: "weg-manager.source/v1",
    id: SOURCE,
    community_id: "community-00000000-0000-4000-8000-000000000098",
    matter_ids: [matterId(5)],
    kind: "mail",
    subject: "Nachricht",
  });
  if (saved !== undefined) {
    notes.seed("WEG Manager/Entscheidungskarten/Vorlage.md", {
      schema: "weg-manager.decision-card/v1",
      id: "decision-card-00000000-0000-4000-8000-000000000031",
      title: "Vorlage",
      community_id: AW,
      matter_ids: [matterId(5)],
      status: "open",
      draft: "Alte Fassung",
      ...saved,
    });
  }
  for (const [path, frontmatter] of Object.entries(extra)) notes.seed(path, frontmatter);
  return appServicesLayer(adapters, { language: "de", developmentMode: false });
};

const filled = Effect.gen(function* () {
  yield* ready;
  const {
    records: [matter],
  } = yield* matterList;
  assert.isDefined(matter);
  return {
    ...formInput(decisionCardType, {}),
    ...decisionCardInitial(matter),
    title: "Wie weiter?",
    option_1_label: "Termin erfragen",
    option_1_consequences: "Der Termin kann geplant werden.",
    recommendation: "option_1",
  };
});

describe("decision cards", () => {
  it.effect(
    "prefills from a matter and writes one card even when two views save before indexing",
    () =>
      Effect.gen(function* () {
        const input = yield* filled;
        assert.strictEqual(input.context, "Beleuchtung\nErgebnis 5");
        assert.strictEqual(input.draft, "Nachfragen.");
        const results = yield* Effect.all(
          [Effect.result(createDecisionCard(input)), Effect.result(createDecisionCard(input))],
          { concurrency: 2 },
        );
        const made = results.find(Result.isSuccess);
        const rejected = results.find(Result.isFailure);
        assert.isDefined(made);
        assert.isDefined(rejected);
        assert.strictEqual(rejected.failure._tag, "DecisionCardDuplicateError");
        const row = yield* findDecisionCard(matterId(5));
        assert.isDefined(row);
        assert.strictEqual(row.path, made.success.path);
        assert.deepInclude((yield* stored(row.path)).frontmatter, {
          schema: "weg-manager.decision-card/v1",
          community_id: AW,
          matter_ids: [matterId(5)],
          status: "open",
          recommendation: "option_1",
        });
      }).pipe(Effect.provide(fixture())),
  );

  it.effect("refuses a newly selected source from another community", () =>
    Effect.gen(function* () {
      const input = yield* filled;
      const outcome = yield* Effect.result(
        createDecisionCard({ ...input, recommendation_source_ids: [SOURCE] }),
      );
      assert(Result.isFailure(outcome));
      assert.strictEqual(outcome.failure._tag, "InvalidDecisionCardError");
      assert.isUndefined(yield* findDecisionCard(matterId(5)));
    }).pipe(Effect.provide(fixture())),
  );

  it.effect(
    "lets a card be recreated after an outside deletion before the first index publish",
    () =>
      Effect.gen(function* () {
        const input = yield* filled;
        const created = yield* createDecisionCard(input);
        yield* (yield* NoteStore).trash(created.path);
        assert.isUndefined(yield* findDecisionCard(matterId(5)));
        const recreated = yield* createDecisionCard(input);
        assert.notStrictEqual(recreated.frontmatter["id"], created.frontmatter["id"]);
      }).pipe(Effect.provide(fixture())),
  );

  it.effect("finds an outside rename before the first index publish by stable id", () =>
    Effect.gen(function* () {
      const input = yield* filled;
      const created = yield* createDecisionCard(input);
      const moved = yield* (yield* NoteStore).rename(created.path, "Verschobene Vorlage");
      const card = yield* findDecisionCard(matterId(5));
      assert.strictEqual(card?.id, created.frontmatter["id"]);
      assert.strictEqual(card?.path, moved.path);
      const result = yield* Effect.result(createDecisionCard(input));
      assert(Result.isFailure(result));
      assert.strictEqual(result.failure._tag, "DecisionCardDuplicateError");
    }).pipe(Effect.provide(fixture())),
  );

  it.effect("reopens an immediate edit on the same note with the latest saved text", () =>
    Effect.gen(function* () {
      const input = yield* filled;
      const note = yield* createDecisionCard(input);
      const card = yield* findDecisionCard(matterId(5));
      assert.isDefined(card);
      const saved = yield* updateDecisionCard(card, {
        ...input,
        draft: "Termin schriftlich erfragen.",
      });
      assert.strictEqual(saved.path, note.path);
      assert.strictEqual(
        (yield* findDecisionCard(matterId(5)))?.values.draft,
        "Termin schriftlich erfragen.",
      );
    }).pipe(Effect.provide(fixture())),
  );

  it.effect("rejects an invalid recommendation after merging with an outside option removal", () =>
    Effect.gen(function* () {
      const input = yield* filled;
      const note = yield* createDecisionCard({ ...input, recommendation: "" });
      const card = yield* findDecisionCard(matterId(5));
      assert.isDefined(card);
      yield* (yield* NoteStore).update(note.path, () =>
        Result.succeed({ remove: ["option_1_label", "option_1_consequences"] }),
      );
      const outcome = yield* Effect.result(updateDecisionCard(card, input));
      assert(Result.isFailure(outcome));
      assert.strictEqual(outcome.failure._tag, "InvalidDecisionCardError");
      assert.isUndefined((yield* stored(note.path)).frontmatter["recommendation"]);
    }).pipe(Effect.provide(fixture())),
  );

  it.effect("reopens the latest edit while the index still has an older card", () =>
    Effect.gen(function* () {
      yield* ready;
      const card = yield* findDecisionCard(matterId(5));
      assert.isDefined(card);
      const input = formInput(decisionCardType, card.frontmatter);
      yield* updateDecisionCard(card, { ...input, draft: "Neue Fassung" });
      assert.strictEqual((yield* findDecisionCard(matterId(5)))?.values.draft, "Neue Fassung");
    }).pipe(Effect.provide(fixture({}))),
  );

  it.effect(
    "continues editing the same card after a rename while the index holds the old path",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const card = yield* findDecisionCard(matterId(5));
        assert.isDefined(card);
        const renamed = yield* updateDecisionCard(card, {
          ...formInput(decisionCardType, card.frontmatter),
          title: "Neuer Titel",
        });
        assert.notStrictEqual(renamed.path, card.path);
        const reopened = yield* findDecisionCard(matterId(5));
        assert.isDefined(reopened);
        assert.strictEqual(reopened.path, renamed.path);
        const saved = yield* updateDecisionCard(reopened, {
          ...formInput(decisionCardType, reopened.frontmatter),
          draft: "Nach dem Umbenennen",
        });
        assert.strictEqual(saved.path, renamed.path);
        assert.strictEqual(saved.frontmatter["draft"], "Nach dem Umbenennen");
      }).pipe(Effect.provide(fixture({}))),
  );

  it.effect("refuses to open a card assigned to the wrong community", () =>
    Effect.gen(function* () {
      yield* ready;
      const result = yield* Effect.result(findDecisionCard(matterId(5)));
      assert(Result.isFailure(result));
      assert.strictEqual(result.failure._tag, "DecisionCardAssociationError");
    }).pipe(
      Effect.provide(fixture({ community_id: "community-00000000-0000-4000-8000-000000000098" })),
    ),
  );

  it.effect(
    "shows a newer card found through its scalar reference and refuses to create a replacement",
    () =>
      Effect.gen(function* () {
        const input = yield* filled;
        const row = yield* findDecisionCard(matterId(5));
        assert.isDefined(row);
        assert.isFalse(row.editable);
        assert.strictEqual(row.frontmatter["schema"], "weg-manager.decision-card/v2");
        const error = yield* Effect.flip(createDecisionCard(input));
        assert.strictEqual(error._tag, "DecisionCardDuplicateError");
      }).pipe(
        Effect.provide(
          fixture({ schema: "weg-manager.decision-card/v2", matter_ids: matterId(5) }),
        ),
      ),
  );

  it.effect("refuses to pick between two indexed cards for the same matter", () =>
    Effect.gen(function* () {
      yield* ready;
      const error = yield* Effect.flip(findDecisionCard(matterId(5)));
      assert.strictEqual(error._tag, "DecisionCardDuplicateError");
    }).pipe(
      Effect.provide(
        fixture(
          {},
          {
            "WEG Manager/Entscheidungskarten/Andere Vorlage.md": {
              schema: "weg-manager.decision-card/v1",
              id: "decision-card-00000000-0000-4000-8000-000000000032",
              community_id: AW,
              matter_ids: [matterId(5)],
              status: "open",
              title: "Andere Vorlage",
            },
          },
        ),
      ),
    ),
  );

  it.effect(
    "accepts linked evidence and keeps the reference when that source later disappears",
    () =>
      Effect.gen(function* () {
        const input = yield* filled;
        const source = "source-00000000-0000-4000-8000-000000000032";
        const withEvidence = {
          ...input,
          context_source_ids: [source],
          resolution_source_id: source,
        };
        const note = yield* createDecisionCard(withEvidence);
        yield* (yield* NoteStore).trash("WEG Manager/Quellen/Angebot.md");
        yield* rebuildNoteIndex;
        const row = yield* findDecisionCard(matterId(5));
        assert.isDefined(row);
        const saved = yield* updateDecisionCard(row, { ...withEvidence, draft: "Zwischenstand" });
        assert.strictEqual(saved.path, note.path);
        assert.deepInclude(saved.frontmatter, {
          context_source_ids: [source],
          resolution_source_id: source,
          draft: "Zwischenstand",
        });
      }).pipe(
        Effect.provide(
          fixture(undefined, {
            "WEG Manager/Quellen/Angebot.md": {
              schema: "weg-manager.source/v1",
              id: "source-00000000-0000-4000-8000-000000000032",
              community_id: AW,
              matter_ids: [matterId(5)],
              kind: "document",
              subject: "Angebot",
              origin: "Ablage",
            },
          }),
        ),
      ),
  );

  it.effect("keeps a newer outside edit when the index overtakes the just-saved row", () =>
    Effect.gen(function* () {
      yield* ready;
      const row = yield* findDecisionCard(matterId(5));
      assert.isDefined(row);
      const input = formInput(decisionCardType, row.frontmatter);
      const note = yield* updateDecisionCard(row, { ...input, draft: "Erste Änderung" });
      yield* (yield* NoteStore).update(note.path, () =>
        Result.succeed({ set: { draft: "Änderung im Vault" } }),
      );
      yield* rebuildNoteIndex;
      assert.strictEqual((yield* findDecisionCard(matterId(5)))?.values.draft, "Änderung im Vault");
    }).pipe(Effect.provide(fixture({}))),
  );

  it.effect(
    "refuses an outside reassignment between loading the card and committing the edit",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const row = yield* findDecisionCard(matterId(5));
        assert.isDefined(row);
        const input = formInput(decisionCardType, row.frontmatter);
        yield* (yield* NoteStore).update(row.path, () =>
          Result.succeed({ set: { matter_ids: [matterId(6)] } }),
        );
        const error = yield* Effect.flip(
          updateDecisionCard(row, { ...input, draft: "Neuer Entwurf" }),
        );
        assert.strictEqual(error._tag, "DecisionCardAssociationError");
        assert.strictEqual((yield* stored(row.path)).frontmatter["draft"], "Alte Fassung");
      }).pipe(Effect.provide(fixture({}))),
  );

  it.effect("refuses a new card for several matters or for a different community", () =>
    Effect.gen(function* () {
      const input = yield* filled;
      const results = yield* Effect.all([
        Effect.flip(createDecisionCard({ ...input, matter_ids: [matterId(5), matterId(6)] })),
        Effect.flip(
          createDecisionCard({
            ...input,
            community_id: "community-00000000-0000-4000-8000-000000000098",
          }),
        ),
      ]);
      assert.deepStrictEqual(
        results.map((error) => error._tag),
        ["InvalidDecisionCardError", "InvalidDecisionCardError"],
      );
      assert.isUndefined(yield* findDecisionCard(matterId(5)));
    }).pipe(Effect.provide(fixture())),
  );

  it.effect("does not decide while the card index is still unavailable", () =>
    Effect.gen(function* () {
      const result = yield* Effect.exit(findDecisionCard(matterId(5)));
      assert(Exit.isFailure(result));
    }).pipe(Effect.provide(fixture())),
  );
});

import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  changeDue,
  matterHistory,
  matterList,
  readReactionSourceProof,
  recordReaction,
  sourceList,
  updateMatter,
} from "../../../../src/application/matters";
import {
  NoteStore,
  rebuildNoteIndex,
  type FrontmatterPatch,
} from "../../../../src/application/notes";
import { matterType } from "../../../../src/domain/matters";
import { formInput } from "../../../../src/domain/notes";
import { testAdapters } from "../../../support/adapters";
import {
  AW,
  FOLDER,
  communityNote,
  matterId,
  matterNote,
  ready,
  stored,
} from "../../../support/matters/fixture";

const NOW = "2026-11-30";
const PATH = FOLDER + "/Zusage.md";
const LINKED = "source-00000000-0000-4000-8000-000000000001";
const UNLINKED = "source-00000000-0000-4000-8000-000000000002";
const SOURCE_FOLDER = "WEG Manager/Quellen/";
const PRIOR = "2026-11-26";
const CURRENT = "2026-12-05";
const LEGACY =
  "## Verlauf\n\n- ? Früherer Eintrag [kind:: note] [actor:: board] [recorded:: 2026-11-20] [id:: alt]\n";

const base = {
  kind: "reply",
  text: "Wir kümmern uns.",
  occurredOn: "",
  sourceId: "",
  sourceOrigin: "Telefonnotiz",
  dueOn: "",
  remaining: "",
  confirmed: false,
};

const accepted = {
  ...base,
  kind: "new_date",
  text: "Neuer Termin akzeptiert.",
  occurredOn: "2026-11-28",
  sourceId: LINKED,
  sourceOrigin: "",
  dueOn: CURRENT,
  confirmed: true,
};

const fulfilled = {
  ...base,
  kind: "fulfilment",
  text: "Abnahme anhand der Unterlagen bestätigt.",
  occurredOn: "2026-11-29",
  confirmed: true,
};

const fixture = (duringWrite?: FrontmatterPatch, writePath = PATH) => {
  const { adapters, notes } = testAdapters({ today: NOW });
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101));
  notes.seed(
    PATH,
    matterNote(5, {
      due_on: PRIOR,
      due_kind: "promise",
      due_checked: "confirmed",
      due_source: "Frühere Mail",
    }),
    LEGACY,
  );
  for (const [id, scopedMatter] of [
    [LINKED, matterId(5)],
    [UNLINKED, matterId(6)],
  ] as const) {
    notes.seed(
      SOURCE_FOLDER + id + ".md",
      {
        schema: "weg-manager.source/v1",
        id,
        community_id: AW,
        matter_ids: [scopedMatter],
        subject: "Eingang",
        origin: "Postfach",
        kind: "mail",
      },
      "Quelle",
    );
  }
  let pendingChange = duringWrite;
  const store = Layer.effect(
    NoteStore,
    Effect.map(NoteStore, (baseStore) =>
      NoteStore.of({
        ...baseStore,
        update: (path, change, body) => {
          const patch = pendingChange;
          if (path !== writePath || patch === undefined)
            return baseStore.update(path, change, body);
          pendingChange = undefined;
          return Effect.andThen(
            baseStore.update(path, () => Result.succeed(patch)),
            baseStore.update(path, change, body),
          );
        },
      }),
    ),
  ).pipe(Layer.provide(notes.layer));
  return appServicesLayer(
    { ...adapters, noteStore: store },
    { language: "de", developmentMode: false },
  );
};

const openMatter = Effect.gen(function* () {
  yield* ready;
  const row = (yield* matterList).records[0];
  assert.isDefined(row);
  return row;
});

const sourceRow = (id: string) =>
  Effect.gen(function* () {
    const row = (yield* sourceList).records.find((source) => source.id === id);
    assert.isDefined(row);
    return row;
  });

const sourceProof = (id: string) => Effect.flatMap(sourceRow(id), readReactionSourceProof);

describe("recording classified reactions (PBI-23)", () => {
  it.effect(
    "records an undated reply and a proved partial delivery without changing the date or status",
    () =>
      Effect.gen(function* () {
        const matter = yield* openMatter;
        const before = yield* stored(PATH);
        yield* recordReaction(matter, base);
        yield* recordReaction(
          matter,
          {
            ...base,
            kind: "partial",
            text: "Ein Teil wurde geliefert.",
            remaining: "Weitere Teile fehlen.",
            sourceId: LINKED,
            sourceOrigin: "",
          },
          yield* sourceProof(LINKED),
        );
        assert.deepStrictEqual(yield* stored(PATH), before);
        const history = (yield* matterHistory(matter)).slice(-2);
        assert.deepInclude(history[0], { kind: "entry" });
        if (history[0]?.kind !== "entry" || history[1]?.kind !== "entry")
          throw new Error("Expected entries.");
        assert.deepInclude(history[0].entry, {
          kind: "reply",
          source: "Telefonnotiz",
          occurred_on: undefined,
        });
        assert.deepInclude(history[1].entry, {
          kind: "partial",
          source_id: LINKED,
          remaining: "Weitere Teile fehlen.",
        });
      }).pipe(Effect.provide(fixture())),
  );

  it.effect(
    "accepts a date in one update with previous and new dates and keeps the matter open",
    () =>
      Effect.gen(function* () {
        const matter = yield* openMatter;
        yield* recordReaction(matter, accepted, yield* sourceProof(LINKED));
        const actual = yield* stored(PATH);
        assert.deepInclude(actual.frontmatter, {
          due_on: CURRENT,
          due_kind: "promise",
          due_checked: "confirmed",
          due_source: "Postfach",
          reply_date_accepted_on: NOW,
          status: "open",
        });
        const history = yield* matterHistory(matter);
        const last = history.at(-1);
        if (last?.kind !== "entry") throw new Error("Expected accepted date entry.");
        assert.deepInclude(last.entry, {
          kind: "new_date",
          previous: PRIOR,
          due_on: CURRENT,
          source_id: LINKED,
        });
        assert.include(yield* NoteStore.use((store) => store.readBody(PATH)), LEGACY);
        yield* rebuildNoteIndex;
        const live = yield* openMatter;
        yield* changeDue(live, {
          due_on: "",
          due_kind: "",
          due_source: "",
          due_checked: "",
          reason: "Termin entfällt",
        });
        const replaced = (yield* stored(PATH)).frontmatter;
        assert.isUndefined(replaced["due_on"]);
        assert.strictEqual(replaced["reply_date_accepted_on"], NOW);
        yield* rebuildNoteIndex;
        const formMatter = yield* openMatter;
        const form = formInput(matterType, formMatter.frontmatter);
        const edited = yield* updateMatter(formMatter, {
          ...form,
          next_step: "Auf Nachweis warten.",
        });
        assert.strictEqual(edited.frontmatter["reply_date_accepted_on"], NOW);
      }).pipe(Effect.provide(fixture())),
  );

  it.effect("records fulfilment, its expected outcome and done day together", () =>
    Effect.gen(function* () {
      const matter = yield* openMatter;
      const actual = yield* recordReaction(matter, fulfilled);
      assert.deepInclude(actual.frontmatter, {
        status: "done",
        done_on: "2026-11-29",
        due_on: PRIOR,
      });
      const last = (yield* matterHistory(matter)).at(-1);
      if (last?.kind !== "entry") throw new Error("Expected fulfilment entry.");
      assert.deepInclude(last.entry, {
        kind: "fulfilment",
        occurred_on: "2026-11-29",
        recorded_on: NOW,
        expected_outcome: matter.values.outcome,
        source: "Telefonnotiz",
      });
    }).pipe(Effect.provide(fixture())),
  );

  it.effect("refuses an unlinked source before writing anything", () =>
    Effect.gen(function* () {
      const matter = yield* openMatter;
      const rejected = yield* Effect.flip(
        recordReaction(matter, { ...accepted, sourceId: UNLINKED }, yield* sourceProof(UNLINKED)),
      );
      assert.deepInclude(rejected, { _tag: "InvalidReactionError", reason: "scope" });
      assert.strictEqual(yield* NoteStore.use((store) => store.readBody(PATH)), LEGACY);
    }).pipe(Effect.provide(fixture())),
  );

  it.effect(
    "checks the prior due date and the expected outcome in the actual atomic callback",
    () =>
      Effect.gen(function* () {
        const matter = yield* openMatter;
        const rejected = yield* Effect.flip(
          recordReaction(matter, accepted, yield* sourceProof(LINKED)),
        );
        assert.deepInclude(rejected, { _tag: "InvalidReactionError", reason: "stale" });
        assert.strictEqual((yield* stored(PATH)).frontmatter["due_on"], "2026-12-01");
        assert.strictEqual(yield* NoteStore.use((store) => store.readBody(PATH)), LEGACY);
      }).pipe(Effect.provide(fixture({ set: { due_on: "2026-12-01" } }))),
  );

  it.effect("does not close after the displayed expected outcome changes during the write", () =>
    Effect.gen(function* () {
      const matter = yield* openMatter;
      const rejected = yield* Effect.flip(recordReaction(matter, fulfilled));
      assert.deepInclude(rejected, { _tag: "InvalidReactionError", reason: "stale" });
      assert.strictEqual((yield* stored(PATH)).frontmatter["status"], "open");
      assert.strictEqual(yield* NoteStore.use((store) => store.readBody(PATH)), LEGACY);
    }).pipe(Effect.provide(fixture({ set: { outcome: "Anderes Ergebnis" } }))),
  );

  it.effect("requires the current metadata of the selected linked proof", () =>
    Effect.gen(function* () {
      const matter = yield* openMatter;
      const shown = yield* sourceProof(LINKED);
      const rejected = yield* Effect.flip(recordReaction(matter, accepted, shown));
      assert.deepInclude(rejected, { _tag: "InvalidReactionError", reason: "stale" });
      assert.strictEqual(yield* NoteStore.use((store) => store.readBody(PATH)), LEGACY);
    }).pipe(
      Effect.provide(
        fixture({ set: { origin: "Anderes Postfach" } }, SOURCE_FOLDER + LINKED + ".md"),
      ),
    ),
  );

  it.effect("rejects a changed source body after proof has been read", () =>
    Effect.gen(function* () {
      const matter = yield* openMatter;
      const source = yield* sourceRow(LINKED);
      const proof = yield* readReactionSourceProof(source);
      yield* NoteStore.use((store) =>
        store.update(
          source.path,
          () => Result.succeed({}),
          () => "Der Nachweis wurde geändert.",
        ),
      );
      const rejected = yield* Effect.flip(recordReaction(matter, accepted, proof));
      assert.deepInclude(rejected, { _tag: "InvalidReactionError", reason: "stale" });
      assert.strictEqual(yield* NoteStore.use((store) => store.readBody(PATH)), LEGACY);
    }).pipe(Effect.provide(fixture())),
  );

  it.effect(
    "keeps the history of a reopened split parent readable without accepting new reactions",
    () =>
      Effect.gen(function* () {
        yield* ready;
        yield* NoteStore.use((store) =>
          store.update(PATH, () => Result.succeed({ set: { split_into_ids: [matterId(6)] } })),
        );
        yield* rebuildNoteIndex;
        const matter = yield* openMatter;
        const rejected = yield* Effect.flip(recordReaction(matter, base));
        assert.deepInclude(rejected, { _tag: "InvalidReactionError", reason: "scope" });
        assert.strictEqual(yield* NoteStore.use((store) => store.readBody(PATH)), LEGACY);
      }).pipe(Effect.provide(fixture())),
  );

  it.effect("keeps an existing formal deadline separate from an incoming promised date", () =>
    Effect.gen(function* () {
      yield* ready;
      yield* NoteStore.use((store) =>
        store.update(PATH, () => Result.succeed({ set: { due_kind: "formal_deadline" } })),
      );
      yield* rebuildNoteIndex;
      const matter = yield* openMatter;
      const rejected = yield* Effect.flip(
        recordReaction(matter, accepted, yield* sourceProof(LINKED)),
      );
      assert.deepInclude(rejected, { _tag: "InvalidReactionError", reason: "scope" });
      assert.deepInclude((yield* stored(PATH)).frontmatter, {
        due_kind: "formal_deadline",
        due_on: PRIOR,
      });
      assert.strictEqual(yield* NoteStore.use((store) => store.readBody(PATH)), LEGACY);
    }).pipe(Effect.provide(fixture())),
  );
});

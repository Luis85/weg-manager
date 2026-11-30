import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { TestClock } from "effect/testing";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { readOverview } from "../../../../src/application/overview";
import { NoteStore, rebuildNoteIndex } from "../../../../src/application/notes";
import {
  confirmHandover,
  handoverList,
  openHandoverMatter,
  readLatestHandover,
} from "../../../../src/application/week";
import { appendEntry } from "../../../../src/domain/matters";
import { testAdapters } from "../../../support/adapters";
import {
  AW,
  FOLDER,
  communityId,
  communityNote,
  contactNote,
  matterId,
  matterNote,
  ready,
  stored,
} from "../../../support/matters/fixture";

const NOW = "2026-11-30";
const CONFIRMED = "2026-11-29T23:30:00.000Z";
const TG = communityId(102);
const PATH = FOLDER + "/Sammelvorgang.md";
const PRIOR = "WEG Manager/Übergaben/Passend.md";
const PLAIN = { text: "Nächste Unterlagen durchsehen.", communityId: AW, matterId: "" };
const LINKED = { text: "Beschluss klären.", communityId: "", matterId: matterId(5) };
const MIXED = {
  focuses: [LINKED, { ...PLAIN, text: "Zweiter Bereich.", communityId: TG }],
  context: "Gemeinsamer Prüfpunkt.",
  communityId: "",
};

const contents = (labels: readonly (readonly [string, string, string | undefined])[]) =>
  labels.reduce(
    (body, [id, recorded_on, occurred_on]) =>
      appendEntry(
        body,
        {
          id,
          recorded_on,
          occurred_on,
          text: id,
          kind: "note",
          actor: "board",
        },
        "\n",
      ),
    "",
  );

const fixture = () => {
  const { adapters, notes } = testAdapters({ today: NOW });
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101, { short_code: "AW" }));
  notes.seed("WEG Manager/Gemeinschaften/B.md", communityNote(102, { short_code: "TG" }));
  notes.seed("WEG Manager/Kontakte/Postfach.md", contactNote(201, AW));
  notes.seed(
    PATH,
    matterNote(5, {
      due_on: "2026-11-25",
      follow_up_on: NOW,
      urgency: "urgent",
      urgency_reason: "cost",
    }),
    contents([
      ["before", "2026-11-27", NOW],
      ["same-day", "2026-11-28", "2026-11-25"],
      ["later", "2026-11-30", undefined],
      ["future", "2026-12-01", undefined],
    ]),
  );
  const seed = (
    path: string,
    id: string,
    fields: Record<string, unknown>,
    body = "Historischer Kontext\n",
  ) =>
    notes.seed(
      "WEG Manager/Übergaben/" + path + ".md",
      {
        schema: "weg-manager.handover/v1",
        title: "Woche",
        flow: "week",
        confirmed: true,
        id: "handover-00000000-0000-4000-8000-00000000000" + id,
        ...fields,
      },
      body,
    );
  seed("Passend", "a", {
    ended_on: "2026-11-28",
    confirmed_at: "2026-11-28T15:00:00Z",
    community_ids: [AW],
  });
  seed("Andere", "b", {
    ended_on: "2026-11-29",
    confirmed_at: "2026-11-29T08:00:00Z",
    community_ids: [TG],
  });
  seed("Unbestätigt", "c", {
    ended_on: NOW,
    confirmed_at: CONFIRMED,
    community_ids: [AW],
    confirmed: false,
  });
  seed("Zukünftig", "d", {
    ended_on: NOW,
    confirmed_at: "2026-11-30T06:00:00Z",
    community_ids: [AW],
  });
  seed("Unstimmig", "e", { ended_on: "2026-11-29", confirmed_at: CONFIRMED, community_ids: [AW] });
  seed("Leer", "f", { ended_on: NOW, confirmed_at: CONFIRMED, community_ids: [AW] }, " \n ");
  return appServicesLayer(adapters, { language: "de", developmentMode: false });
};

describe("confirming and reading weekly handovers (PBI-25)", () => {
  it.effect(
    "appends separate notes and projects mixed scope without exposing shared body or path",
    () =>
      Effect.gen(function* () {
        yield* ready;
        yield* TestClock.setTime(Date.parse(CONFIRMED));
        const before = yield* stored(PATH);
        const first = yield* confirmHandover(MIXED);
        const repeated = yield* confirmHandover(MIXED);
        assert.notStrictEqual(first.path, repeated.path);
        assert.deepInclude(first.frontmatter, {
          ended_on: NOW,
          confirmed_at: CONFIRMED,
          confirmed: true,
          flow: "week",
          community_ids: [AW, TG],
          focus_1: LINKED.text,
          focus_1_community_id: AW,
          focus_1_matter_id: LINKED.matterId,
          focus_2_community_id: TG,
        });
        yield* rebuildNoteIndex;
        const scoped = yield* readLatestHandover(AW);
        assert.isDefined(scoped);
        assert.deepInclude(scoped, { communityIds: [AW], contextHidden: true });
        assert.deepStrictEqual(scoped.focuses, [
          { text: LINKED.text, communityId: AW, matterId: LINKED.matterId },
        ]);
        assert.isUndefined(scoped.path);
        assert.isUndefined(scoped.context);
        const global = yield* readLatestHandover();
        assert.isDefined(global);
        assert.deepInclude(global, {
          communityIds: [AW, TG],
          context: MIXED.context,
          contextHidden: false,
        });
        assert.isTrue(global.path === first.path || global.path === repeated.path);
        assert.deepStrictEqual(yield* stored(PATH), before);
        assert.lengthOf((yield* handoverList).records, 8);
      }).pipe(Effect.provide(fixture())),
  );

  it.effect(
    "permits context-only in one explicitly named community and rejects conflicting associations",
    () =>
      Effect.gen(function* () {
        yield* ready;
        yield* TestClock.setTime(Date.parse(CONFIRMED));
        const invalid = yield* Effect.flip(
          confirmHandover({ ...MIXED, focuses: [{ ...LINKED, communityId: TG }] }),
        );
        assert.deepInclude(invalid, { _tag: "InvalidHandoverError", reason: "scope" });
        const note = yield* confirmHandover({
          focuses: [],
          context: "Nur Kontext",
          communityId: AW,
        });
        yield* rebuildNoteIndex;
        const scoped = yield* readLatestHandover(AW);
        assert.isDefined(scoped);
        assert.deepInclude(scoped, {
          communityIds: [AW],
          context: "Nur Kontext",
          contextHidden: false,
        });
        assert.isUndefined(scoped.path);
        assert.strictEqual((yield* readLatestHandover())?.path, note.path);
      }).pipe(Effect.provide(fixture())),
  );

  it.effect(
    "chooses the latest matching confirmation before applying the history cut and labels same-day entries",
    () =>
      Effect.gen(function* () {
        yield* ready;
        yield* TestClock.setTime(Date.parse(CONFIRMED));
        const overview = yield* readOverview(AW);
        assert.strictEqual(overview.handover?.endedOn, "2026-11-28");
        assert.isTrue(overview.handoverUnavailable);
        assert.strictEqual(overview.activitySince, "2026-11-28");
        assert.deepStrictEqual(
          overview.activity.map(({ entry, period }) => [entry.text, period]),
          [
            ["later", "after-handover"],
            ["same-day", "on-handover-day"],
          ],
        );
        assert.strictEqual((yield* readOverview()).handover?.endedOn, "2026-11-29");
        assert.lengthOf(overview.urgent, 1);
        assert.lengthOf(overview.deadlines, 2);
      }).pipe(Effect.provide(fixture())),
  );
  it.effect("keeps historical focus text and guards live navigation after a matter is moved", () =>
    Effect.gen(function* () {
      yield* ready;
      yield* TestClock.setTime(Date.parse(CONFIRMED));
      yield* confirmHandover(MIXED);
      yield* rebuildNoteIndex;
      const [prior] = (yield* readLatestHandover(AW))?.focuses ?? [];
      assert.isDefined(prior);
      assert.strictEqual(prior.matterId, LINKED.matterId);
      yield* openHandoverMatter(prior);
      yield* NoteStore.use((store) =>
        store.update(PATH, () => Result.succeed({ set: { community_id: TG } })),
      );
      const stale = yield* Effect.flip(openHandoverMatter(prior));
      assert.deepInclude(stale, { _tag: "InvalidHandoverError", reason: "scope" });
      assert.deepStrictEqual((yield* readLatestHandover(AW))?.focuses, [
        { text: LINKED.text, communityId: AW },
      ]);
    }).pipe(Effect.provide(fixture())),
  );

  it.effect("keeps urgent work visible when only unusable confirmation notes remain", () =>
    Effect.gen(function* () {
      yield* ready;
      yield* TestClock.setTime(Date.parse(CONFIRMED));
      yield* NoteStore.use((store) => store.trash(PRIOR));
      yield* rebuildNoteIndex;
      const failure = yield* Effect.flip(readLatestHandover(AW));
      assert.deepInclude(failure, { _tag: "InvalidHandoverError", reason: "stale" });
      const overview = yield* readOverview(AW);
      assert.isUndefined(overview.handover);
      assert.isTrue(overview.handoverUnavailable);
      assert.strictEqual(overview.activitySince, "2026-11-24");
      assert.deepStrictEqual(
        overview.activity.map(({ entry, period }) => [entry.text, period]),
        [
          ["later", "recent"],
          ["same-day", "recent"],
          ["before", "recent"],
        ],
      );
      assert.lengthOf(overview.urgent, 1);
      assert.lengthOf(overview.deadlines, 2);
    }).pipe(Effect.provide(fixture())),
  );
});

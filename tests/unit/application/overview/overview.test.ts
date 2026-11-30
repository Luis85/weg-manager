import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  matterList,
  readPortalReview,
  reviewPortalSource,
  setMatterUrgency,
  sourceList,
  sourceText,
} from "../../../../src/application/matters";
import {
  NoteStore,
  NoteUnreadableError,
  rebuildNoteIndex,
} from "../../../../src/application/notes";
import { readOverview } from "../../../../src/application/overview";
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

const TODAY = "2026-11-30";
const TG = communityId(102);
const matterPath = (number: number) => FOLDER + "/" + number + ".md";
const PORTAL = "WEG Manager/Quellen/Portal.md";
const MAIL = "WEG Manager/Quellen/Mail.md";
const sourceNote = (suffix: string, more: Record<string, unknown>) => ({
  id: "source-00000000-0000-4000-8000-00000000000" + suffix,
  schema: "weg-manager.source/v1",
  subject: "Nachricht",
  community_id: AW,
  kind: "portal",
  origin: "Postfach",
  ...more,
});
const historyBody = (text: string, recorded_on: string, occurred_on?: string) =>
  appendEntry("", { id: text, text, recorded_on, occurred_on, kind: "note", actor: "board" }, "\n");

const fixture = (failedPath?: string, changePortalOnWrite = false) => {
  const { adapters, notes } = testAdapters({ today: TODAY });
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101, { short_code: "AW" }));
  notes.seed("WEG Manager/Gemeinschaften/B.md", communityNote(102, { short_code: "TG" }));
  notes.seed("WEG Manager/Kontakte/Verwaltung.md", contactNote(201, AW));
  notes.seed(
    matterPath(5),
    matterNote(5, { due_on: "2026-11-28", follow_up_on: TODAY }),
    historyBody("recent", "2026-11-24", "2026-11-05"),
  );
  notes.seed(
    matterPath(6),
    matterNote(6, {
      due_on: TODAY,
      status: "done",
      done_on: TODAY,
      urgency: "urgent",
      urgency_reason: "cost",
    }),
    historyBody("closed", TODAY),
  );
  notes.seed(
    matterPath(7),
    matterNote(7, { due_on: "2026-12-01" }),
    historyBody("old", "2026-11-23", TODAY),
  );
  notes.seed(
    matterPath(8),
    matterNote(8, { community_id: TG, due_on: TODAY }),
    historyBody("other", TODAY),
  );
  notes.seed(PORTAL, sourceNote("1", { matter_ids: [matterId(5)] }), "Portalnachricht.");
  notes.seed(MAIL, sourceNote("2", { kind: "mail", matter_ids: [matterId(5)] }));
  notes.seed(
    "WEG Manager/Quellen/Fremd.md",
    sourceNote("3", { community_id: TG, matter_ids: [matterId(8)] }),
  );
  let pendingPortalEdit = changePortalOnWrite;
  const noteStore = Layer.effect(
    NoteStore,
    Effect.map(NoteStore, (base) =>
      NoteStore.of({
        ...base,
        update: (file, change, edit) => {
          if (file === failedPath)
            return Effect.fail(new NoteUnreadableError({ cause: new Error("read interrupted") }));
          if (file !== PORTAL || !pendingPortalEdit) return base.update(file, change, edit);
          pendingPortalEdit = false;
          return Effect.andThen(
            base.update(
              file,
              () => Result.succeed({}),
              () => "Geänderte Nachricht.",
            ),
            base.update(file, change, edit),
          );
        },
      }),
    ),
  ).pipe(Layer.provide(notes.layer));
  return appServicesLayer({ ...adapters, noteStore }, { language: "de", developmentMode: false });
};

const firstMatter = Effect.map(matterList, ({ records }) => {
  const row = records.find((matter) => matter.id === matterId(5));
  assert.isDefined(row);
  return row;
});
const sourceAt = (path: string) =>
  Effect.map(sourceList, ({ records }) => {
    const row = records.find((source) => source.path === path);
    assert.isDefined(row);
    return row;
  });

describe("reading and updating the interim overview (PBI-24)", () => {
  it.effect(
    "retains scoped closed activity and includes overdue and same-day dates with independent follow-ups",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const overview = yield* readOverview(AW);
        assert.deepStrictEqual(
          overview.activity.map(({ entry }) => [entry.text, entry.occurred_on]),
          [
            ["closed", undefined],
            ["recent", "2026-11-05"],
          ],
        );
        assert.deepStrictEqual(
          overview.deadlines.map(({ kind, day, state }) => [kind, day, state]),
          [
            ["due", "2026-11-28", "overdue"],
            ["follow_up", TODAY, "upcoming"],
          ],
        );
        assert.deepStrictEqual(overview.urgent, []);
        assert.deepStrictEqual(
          overview.coverage.unreviewedPortalSources.map((row) => row.path),
          [PORTAL],
        );
        assert.deepStrictEqual(
          (yield* readOverview(TG)).activity.map(({ entry }) => entry.text),
          ["other"],
        );
        assert.sameMembers(
          (yield* readOverview()).activity.map(({ entry }) => entry.text),
          ["closed", "recent", "other"],
        );
      }).pipe(Effect.provide(fixture())),
  );

  it.effect("reads incomplete history honestly while retaining readable recent records", () =>
    Effect.gen(function* () {
      yield* ready;
      yield* NoteStore.use((store) =>
        store.update(
          matterPath(7),
          () => Result.succeed({}),
          () =>
            historyBody("broken-day", "not-a-date").replace(
              "## Verlauf",
              "## Verlauf\n\n- malformed",
            ),
        ),
      );
      const overview = yield* readOverview(AW);
      assert.strictEqual(overview.coverage.state, "incomplete");
      assert.deepStrictEqual(
        overview.coverage.historyGaps.map(({ matter, reason }) => [matter.path, reason]).toSorted(),
        [
          [matterPath(5), "unreadable"],
          [matterPath(7), "malformed"],
        ],
      );
      assert.deepStrictEqual(
        overview.activity.map(({ entry }) => entry.text),
        ["closed"],
      );
    }).pipe(Effect.provide(fixture(matterPath(5)))),
  );

  it.effect(
    "applies and resets manual urgency without moving or removing due and follow-up dates",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const before = yield* stored(matterPath(5));
        yield* setMatterUrgency(yield* firstMatter, {
          urgency: "urgent",
          reason: "signature",
          note: "",
        });
        yield* rebuildNoteIndex;
        assert.deepStrictEqual(
          (yield* readOverview(AW)).urgent.map((each) => each.id),
          [matterId(5)],
        );
        const urgent = yield* firstMatter;
        const deferred = yield* setMatterUrgency(urgent, {
          urgency: "deferred",
          reason: "signature",
          note: "Erledigung eingeplant.",
        });
        assert.deepInclude(deferred.frontmatter, {
          urgency: "deferred",
          urgency_note: "Erledigung eingeplant.",
        });
        assert.isUndefined(deferred.frontmatter["urgency_reason"]);
        yield* rebuildNoteIndex;
        const overview = yield* readOverview(AW);
        assert.deepStrictEqual(overview.urgent, []);
        assert.lengthOf(overview.deadlines, 2);
        yield* setMatterUrgency(yield* firstMatter, { urgency: "", reason: "", note: "" });
        assert.deepStrictEqual(yield* stored(matterPath(5)), before);
      }).pipe(Effect.provide(fixture())),
  );

  it.effect(
    "requires an explicit portal review even for linked sources and guards against stale scope",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const prior = yield* sourceAt(PORTAL);
        const body = yield* sourceText(prior);
        const review = yield* reviewPortalSource(prior, body);
        assert.strictEqual(review.frontmatter["portal_reviewed_on"], TODAY);
        yield* rebuildNoteIndex;
        assert.deepStrictEqual((yield* readOverview(AW)).coverage.unreviewedPortalSources, []);
        const mail = yield* Effect.flip(reviewPortalSource(yield* sourceAt(MAIL), ""));
        assert.deepInclude(mail, { _tag: "InvalidPortalReviewError", reason: "scope" });
        yield* NoteStore.use((store) =>
          store.update(PORTAL, () => Result.succeed({ set: { community_id: TG } })),
        );
        const stale = yield* Effect.flip(reviewPortalSource(prior, body));
        assert.deepInclude(stale, { _tag: "InvalidPortalReviewError", reason: "stale" });
      }).pipe(Effect.provide(fixture())),
  );

  it.effect("keeps overview loading until vault metadata is ready", () =>
    Effect.gen(function* () {
      const overview = yield* readOverview(AW);
      assert.strictEqual(overview.coverage.state, "loading");
      assert.isFalse(overview.coverage.indexUnavailable);
    }).pipe(Effect.provide(fixture())),
  );

  it.effect(
    "does not show a matter body reassigned to a different community behind the index",
    () =>
      Effect.gen(function* () {
        yield* ready;
        yield* NoteStore.use((store) =>
          store.update(
            matterPath(5),
            () => Result.succeed({ set: { community_id: TG } }),
            () => historyBody("Reassigned", TODAY),
          ),
        );
        const overview = yield* readOverview(AW);
        assert.deepStrictEqual(
          overview.activity.map(({ entry }) => entry.text),
          ["closed"],
        );
        assert.deepStrictEqual(
          overview.coverage.historyGaps.map(({ matter, reason }) => [matter.path, reason]),
          [[matterPath(5), "unreadable"]],
        );
      }).pipe(Effect.provide(fixture())),
  );

  it.effect("refuses an urgency change if the dated context changes after it was shown", () =>
    Effect.gen(function* () {
      yield* ready;
      const shown = yield* firstMatter;
      yield* NoteStore.use((store) =>
        store.update(shown.path, () => Result.succeed({ set: { due_on: "2026-12-10" } })),
      );
      const error = yield* Effect.flip(
        setMatterUrgency(shown, { urgency: "deferred", reason: "", note: "Nach Beratung" }),
      );
      assert.deepInclude(error, { _tag: "InvalidMatterUrgencyError", reason: "stale" });
      assert.isUndefined((yield* stored(shown.path)).frontmatter["urgency"]);
    }).pipe(Effect.provide(fixture())),
  );

  it.effect("refuses to mark a portal message revised during its review write", () =>
    Effect.gen(function* () {
      yield* ready;
      const shown = yield* sourceAt(PORTAL);
      const error = yield* Effect.flip(reviewPortalSource(shown, yield* sourceText(shown)));
      assert.deepInclude(error, { _tag: "InvalidPortalReviewError", reason: "stale" });
      assert.isUndefined((yield* stored(shown.path)).frontmatter["portal_reviewed_on"]);
    }).pipe(Effect.provide(fixture(undefined, true))),
  );

  it.effect(
    "does not preview the text at a portal path after it was moved into another community",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const shown = yield* sourceAt(PORTAL);
        assert.strictEqual(yield* readPortalReview(shown), "Portalnachricht.");
        yield* NoteStore.use((store) =>
          store.update(
            shown.path,
            () => Result.succeed({ set: { community_id: TG } }),
            () => "Nachricht einer anderen Gemeinschaft.",
          ),
        );
        const error = yield* Effect.flip(readPortalReview(shown));
        assert.deepInclude(error, { _tag: "InvalidPortalReviewError", reason: "stale" });
      }).pipe(Effect.provide(fixture())),
  );
});

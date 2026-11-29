import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { TestClock } from "effect/testing";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { NoteStore, rebuildNoteIndex } from "../../../../src/application/notes";
import {
  confirmDecisions,
  decisionCardList,
  deferDecision,
  findDecisionCard,
  reopenDecision,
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

const TODAY = "2026-11-29";
const CONFIRMED_AT = "2026-11-29T23:02:37.123Z";
const cardPath = (n: number) => `WEG Manager/Entscheidungskarten/Karte ${n}.md`;
const matterPath = (n: number) => `${FOLDER}/Vorgang ${n}.md`;
const cardId = (n: number) =>
  `decision-card-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const fixture = (firstMatterIds: unknown = [matterId(5)]) => {
  const { adapters, notes, today } = testAdapters({ today: TODAY });
  notes.seed("WEG Manager/Gemeinschaften/West.md", communityNote(101));
  notes.seed("WEG Manager/Kontakte/Verwaltung.md", contactNote(201, AW, { id: MANAGER }));
  for (const n of [5, 6]) {
    notes.seed(matterPath(n), matterNote(n));
    notes.seed(cardPath(n), {
      schema: "weg-manager.decision-card/v1",
      id: cardId(n),
      community_id: AW,
      matter_ids: n === 5 ? firstMatterIds : [matterId(n)],
      status: "open",
      title: `Karte ${n}`,
      option_1_label: "Vergleichsangebot einholen",
      option_1_detail: "Eine zweite Firma anfragen",
      option_1_consequences: "Ein Angebot kommt hinzu",
      option_2_label: "Ergebnis abwarten",
      option_2_consequences: "Der nächste Termin bleibt offen",
      recommendation: "option_1",
    });
  }
  return { layer: appServicesLayer(adapters, { language: "de", developmentMode: false }), today };
};

const find = (n = 5) =>
  Effect.gen(function* () {
    const card = yield* findDecisionCard(matterId(n));
    assert.isDefined(card);
    return card;
  });

const confirm = (choice = "option_1", note = "") =>
  Effect.gen(function* () {
    const card = yield* find();
    return yield* confirmDecisions([{ card, choice, note }]);
  });

describe("decision confirmation and deferral (PBI-16)", () => {
  it.effect("confirms a batch per card and writes the explicit choice, note and full moment", () =>
    Effect.gen(function* () {
      yield* ready;
      yield* TestClock.setTime(Date.parse(CONFIRMED_AT));
      const first = yield* find();
      const second = yield* find(6);
      const before = yield* stored(matterPath(5));
      assert.lengthOf((yield* decisionCardList).records, 2);
      const result = yield* confirmDecisions([
        { card: first, choice: "option_2", note: "  Für die Sitzung  " },
        { card: second, choice: "", note: "" },
      ]);
      assert.deepInclude(result[0], { id: cardId(5), outcome: "confirmed" });
      assert.deepInclude(result[1], { id: cardId(6), outcome: "failed" });
      assert.deepInclude((yield* stored(cardPath(5))).frontmatter, {
        status: "decided",
        choice: "option_2",
        note: "Für die Sitzung",
        decided_at: CONFIRMED_AT,
        community_id: AW,
        matter_ids: [matterId(5)],
        recommendation: "option_1",
      });
      assert.strictEqual((yield* stored(cardPath(6))).frontmatter["status"], "open");
      assert.deepStrictEqual(yield* stored(matterPath(5)), before);
    }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect("defers until a future review date and restores eligibility on that day", () => {
    const { layer, today } = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const card = yield* find();
      const refused = yield* Effect.flip(deferDecision(card, TODAY));
      assert.strictEqual(refused._tag, "InvalidDecisionCardError");
      const saved = yield* deferDecision(card, "2026-11-30");
      assert.deepInclude(saved.frontmatter, { status: "deferred", review_on: "2026-11-30" });
      assert.strictEqual((yield* find()).values.status, "deferred");
      assert.strictEqual((yield* confirm())[0]?.outcome, "failed");
      assert.strictEqual((yield* stored(matterPath(5))).frontmatter["status"], "open");
      today.set("2026-11-30");
      assert.strictEqual((yield* confirm())[0]?.outcome, "confirmed");
      assert.isUndefined((yield* stored(cardPath(5))).frontmatter["review_on"]);
    }).pipe(Effect.provide(layer));
  });

  it.effect("explicitly reopens a confirmation, retains its details and accepts a new choice", () =>
    Effect.gen(function* () {
      yield* ready;
      yield* TestClock.setTime(Date.parse(CONFIRMED_AT));
      assert.strictEqual((yield* confirm("option_1", "Zur Kenntnis"))[0]?.outcome, "confirmed");
      assert.strictEqual((yield* confirm("option_2"))[0]?.outcome, "failed");
      const reopened = yield* reopenDecision(yield* find());
      assert.deepInclude(reopened.frontmatter, {
        status: "open",
        choice: "option_1",
        note: "Zur Kenntnis",
        decided_at: CONFIRMED_AT,
      });
      const card = yield* find();
      const input = formInput(decisionCardType, card.frontmatter);
      const locked = yield* Effect.flip(
        updateDecisionCard(card, { ...input, option_1_detail: "Andere Bedeutung" }),
      );
      assert.strictEqual(locked._tag, "InvalidDecisionCardError");
      yield* updateDecisionCard(card, {
        ...input,
        option_2_detail: "Weitere Informationen erfragen",
        choice: "option_2",
        note: "Andere Notiz",
        decided_at: "2026-11-27T00:00:00Z",
      });
      const previous = (yield* stored(cardPath(5))).frontmatter;
      assert.deepInclude(previous, { choice: "option_1", note: "Zur Kenntnis" });
      assert.strictEqual(previous["decided_at"], CONFIRMED_AT);
      const secondAt = "2026-11-29T23:03:00.123Z";
      yield* TestClock.setTime(Date.parse(secondAt));
      assert.strictEqual((yield* confirm("option_2"))[0]?.outcome, "confirmed");
      const renewed = (yield* stored(cardPath(5))).frontmatter;
      assert.deepInclude(renewed, { choice: "option_2", decided_at: secondAt, status: "decided" });
      assert.isUndefined(renewed["note"]);
    }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect(
    "does not save a content form or staged option across an intervening confirmation",
    () =>
      Effect.gen(function* () {
        yield* ready;
        const before = yield* find();
        yield* confirm("option_1");
        const decided = yield* find();
        yield* reopenDecision(decided);
        const stale = yield* confirmDecisions([{ card: before, choice: "option_2", note: "" }]);
        assert.strictEqual(
          stale[0]?.outcome === "failed" && stale[0].error._tag,
          "DecisionCardChangedError",
        );
        const input = formInput(decisionCardType, before.frontmatter);
        const error = yield* Effect.flip(
          updateDecisionCard(before, { ...input, draft: "Entwurf" }),
        );
        assert.strictEqual(error._tag, "DecisionCardChangedError");
        const after = (yield* stored(before.path)).frontmatter;
        assert.deepInclude(after, { status: "open", choice: "option_1" });
        assert.isUndefined(after["draft"]);
      }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect("does not confirm an option whose content changed after it was staged", () =>
    Effect.gen(function* () {
      yield* ready;
      const card = yield* find();
      yield* (yield* NoteStore).update(card.path, () =>
        Result.succeed({ set: { option_1_detail: "Geänderte Auswirkung" } }),
      );
      const result = yield* confirmDecisions([{ card, choice: "option_1", note: "" }]);
      assert.strictEqual(
        result[0]?.outcome === "failed" && result[0].error._tag,
        "DecisionCardChangedError",
      );
      assert.strictEqual((yield* stored(card.path)).frontmatter["status"], "open");
    }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect("does not confirm a stale card after deferral or reassignment", () =>
    Effect.gen(function* () {
      yield* ready;
      const card = yield* find();
      yield* deferDecision(card, "2026-11-30");
      const afterDefer = yield* confirmDecisions([{ card, choice: "option_1", note: "" }]);
      assert.strictEqual(
        afterDefer[0]?.outcome === "failed" && afterDefer[0].error._tag,
        "DecisionCardChangedError",
      );
      const second = yield* find(6);
      yield* (yield* NoteStore).update(second.path, () =>
        Result.succeed({ set: { matter_ids: [matterId(5)] } }),
      );
      const reassigned = yield* confirmDecisions([{ card: second, choice: "option_1", note: "" }]);
      assert.strictEqual(
        reassigned[0]?.outcome === "failed" && reassigned[0].error._tag,
        "DecisionCardAssociationError",
      );
      assert.strictEqual((yield* stored(second.path)).frontmatter["status"], "open");
    }).pipe(Effect.provide(fixture().layer)),
  );
  it.effect("refuses a grouped card when a second card also claims one of its matters", () =>
    Effect.gen(function* () {
      yield* ready;
      const result = (yield* confirm())[0];
      assert.strictEqual(
        result?.outcome === "failed" && result.error._tag,
        "DecisionCardDuplicateError",
      );
      assert.strictEqual((yield* stored(cardPath(5))).frontmatter["status"], "open");
    }).pipe(Effect.provide(fixture([matterId(5), matterId(6)]).layer)),
  );

  it.effect("refuses to write when an associated matter id is ambiguous", () =>
    Effect.gen(function* () {
      yield* ready;
      const card = yield* find();
      yield* (yield* NoteStore).create({
        folder: FOLDER,
        name: "Zweiter Vorgang",
        frontmatter: matterNote(5),
      });
      yield* rebuildNoteIndex;
      const result = (yield* confirmDecisions([{ card, choice: "option_1", note: "" }]))[0];
      assert.strictEqual(
        result?.outcome === "failed" && result.error._tag,
        "DecisionCardAssociationError",
      );
      assert.strictEqual((yield* stored(cardPath(5))).frontmatter["status"], "open");
    }).pipe(Effect.provide(fixture().layer)),
  );

  it.effect("rejects malformed associations at loading and during the write", () =>
    Effect.gen(function* () {
      yield* ready;
      const before = yield* find();
      const malformed = (yield* confirm())[0];
      assert.strictEqual(
        malformed?.outcome === "failed" && malformed.error._tag,
        "DecisionCardAssociationError",
      );
      yield* updateDecisionCard(before, formInput(decisionCardType, before.frontmatter));
      const repaired = yield* find();
      assert.deepStrictEqual(repaired.values.matter_ids, [matterId(5)]);
      yield* (yield* NoteStore).update(repaired.path, () =>
        Result.succeed({ set: { matter_ids: matterId(5) } }),
      );
      const changed = (yield* confirmDecisions([
        { card: repaired, choice: "option_1", note: "" },
      ]))[0];
      assert.strictEqual(
        changed?.outcome === "failed" && changed.error._tag,
        "DecisionCardAssociationError",
      );
      assert.strictEqual((yield* stored(repaired.path)).frontmatter["status"], "open");
    }).pipe(Effect.provide(fixture(matterId(5)).layer)),
  );
});

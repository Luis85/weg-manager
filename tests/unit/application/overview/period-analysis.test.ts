import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { NoteStore } from "../../../../src/application/notes";
import { readPeriodAnalysis } from "../../../../src/application/overview/period-analysis";
import { appendEntry, type HistoryEntry } from "../../../../src/domain/matters";
import { testAdapters } from "../../../support/adapters";
import {
  AW,
  FOLDER,
  communityId,
  communityNote,
  matterId,
  matterNote,
  ready,
} from "../../../support/matters/fixture";

const TG = communityId(102);
const period = { communityId: AW, start: "2026-11-02", end: "2026-11-20" };
const matterPath = (n: number) => `${FOLDER}/Fall ${n}.md`;
const sourcePath = (n: number) => `WEG Manager/Quellen/Beleg ${n}.md`;
const sourceId = (n: number) => `source-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const event = (
  id: number,
  kind: HistoryEntry["kind"],
  day: string | undefined,
  evidence: Partial<HistoryEntry> = {},
): HistoryEntry => ({
  id: String(id).padStart(8, "0"),
  kind,
  text: `Ereignis ${id}`,
  source: "Verlaufsbeleg",
  actor: "board",
  occurred_on: day,
  recorded_on: "2026-11-27",
  ...evidence,
});
const body = (...events: readonly HistoryEntry[]) =>
  events.reduce((note, entry) => appendEntry(note, entry, "\n"), "");

const shown = ({ id, occurred_on, text, source }: HistoryEntry) => ({
  id,
  occurredOn: occurred_on,
  text,
  ...(source === undefined ? {} : { source: { label: source } }),
});

const setup = () => {
  const { adapters, notes } = testAdapters({ today: "2026-11-30" });
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101, { name: "Gemeinschaft A" }));
  notes.seed("WEG Manager/Gemeinschaften/B.md", communityNote(102, { name: "Gemeinschaft B" }));
  const seed = (
    n: number,
    events: readonly HistoryEntry[],
    community = AW,
    fields?: Record<string, unknown>,
  ) =>
    notes.seed(
      matterPath(n),
      matterNote(n, { community_id: community, ...fields }),
      body(...events),
    );
  const source = (n: number, community: string, matterIds: readonly string[], subject: string) =>
    notes.seed(sourcePath(n), {
      id: sourceId(n),
      schema: "weg-manager.source/v1",
      kind: "document",
      community_id: community,
      matter_ids: matterIds,
      subject,
      origin: "Ablage",
    });
  return {
    seed,
    source,
    layer: appServicesLayer(adapters, { language: "de", developmentMode: false }),
  };
};

describe("period analysis (PBI-36)", () => {
  it.effect(
    "selects completed pairs by end date and separates acknowledgements, replies and fulfilment",
    () => {
      const { seed, source, layer } = setup();
      seed(1, [
        event(1, "request", "2026-11-01", { source: "Versandvermerk" }),
        event(2, "acknowledgement", "2026-11-02", { source_id: sourceId(1) }),
        event(3, "reply", "2026-11-05", { source: "Antwortnachweis" }),
        event(4, "new_date", "2026-11-08", { due_on: "2026-11-19", source: "Bestätigte Zusage" }),
        event(5, "new_date", "2026-11-15"),
        event(6, "fulfilment", "2026-11-20", {
          expected_outcome: "Maßnahme durchgeführt",
          source: "Erfüllungsnachweis",
        }),
        event(7, "reply", "2026-11-21", { source: "Späterer Eingang" }),
      ]);
      seed(2, [event(1, "request", "2026-11-01"), event(2, "reply", "2026-11-04")], TG);
      source(1, AW, [matterId(1)], "Empfangsbeleg");
      return Effect.gen(function* () {
        yield* ready;
        const { rows } = yield* readPeriodAnalysis(period);
        assert.deepEqual(
          rows.map(({ matterId: id, metric, state, days }) => ({ id, metric, state, days })),
          [
            { id: matterId(1), metric: "acknowledgement", state: "complete", days: 1 },
            { id: matterId(1), metric: "reply", state: "complete", days: 4 },
            { id: matterId(1), metric: "fulfilment", state: "complete", days: 12 },
          ],
        );
        const acknowledgement = rows.find(({ metric }) => metric === "acknowledgement");
        assert.deepInclude(acknowledgement?.end?.source, {
          label: "Empfangsbeleg",
          path: sourcePath(1),
        });
        assert.strictEqual(acknowledgement?.start?.occurredOn, "2026-11-01");
        assert.deepEqual(acknowledgement?.start?.source, { label: "Versandvermerk" });
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect("keeps open ages separate and does not invent an age or an answer date", () => {
    const { seed, layer } = setup();
    seed(1, [event(1, "request", "2026-11-01"), event(2, "reply", "2026-11-21")]);
    seed(2, [event(3, "request", undefined)]);
    seed(3, [event(4, "request", "2026-11-10"), event(5, "reply", undefined, { source: "Mail" })]);
    seed(4, [event(6, "request", "2026-10-25"), event(7, "reply", "2026-10-28")]);
    return Effect.gen(function* () {
      yield* ready;
      const { rows } = yield* readPeriodAnalysis(period);
      assert.deepEqual(
        rows
          .filter(({ metric }) => metric === "reply")
          .map(({ matterId: id, state, days }) => ({ id, state, days })),
        [
          { id: matterId(1), state: "open", days: 19 },
          { id: matterId(2), state: "unknown", days: undefined },
          { id: matterId(3), state: "unknown", days: undefined },
        ],
      );
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "lets the board resolve ambiguous pairs and rejects reversed, duplicated or foreign choices",
    () => {
      const { seed, layer } = setup();
      const from = event(1, "request", "2026-11-04");
      const alternative = event(2, "request", "2026-11-07");
      const reply = event(3, "reply", "2026-11-10");
      const earlier = event(4, "reply", "2026-11-03");
      seed(1, [from, alternative, reply, earlier]);
      seed(2, [from, reply], TG);
      const choice = {
        matterId: matterId(1),
        metric: "reply" as const,
        start: shown(alternative),
        end: shown(reply),
      };
      return Effect.gen(function* () {
        yield* ready;
        const unresolved = yield* readPeriodAnalysis(period);
        assert.isFalse(
          unresolved.rows.some(({ metric, state }) => metric === "reply" && state === "complete"),
        );
        assert.deepEqual(
          unresolved.candidates
            .find(({ metric }) => metric === "reply")
            ?.starts.map(({ id }) => id),
          [from.id, alternative.id],
        );
        assert.deepEqual(
          unresolved.candidates.find(({ metric }) => metric === "reply")?.ends.map(({ id }) => id),
          [reply.id],
        );
        const selected = yield* readPeriodAnalysis({ ...period, choices: [choice] });
        assert.deepInclude(
          selected.rows.find(({ metric, state }) => metric === "reply" && state === "complete"),
          { days: 3 },
        );
        for (const choices of [
          [{ ...choice, end: shown(earlier) }],
          [choice, { ...choice, start: shown(from) }],
          [{ ...choice, matterId: matterId(2) }],
        ]) {
          const failure = yield* Effect.flip(readPeriodAnalysis({ ...period, choices }));
          assert.deepInclude(failure, { _tag: "InvalidPeriodAnalysisError", reason: "choice" });
        }
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect(
    "uses reviewed lead-time endpoints with local evidence and rejects stale source scope",
    () => {
      const { seed, source, layer } = setup();
      const offer = event(1, "note", "2026-08-01", {
        source_id: sourceId(1),
        text: "Angebot eingegangen",
      });
      const resolution = event(2, "note", "2026-11-15", {
        source: "Sitzungsprotokoll",
        text: "Beschluss gefasst",
      });
      seed(1, [offer, resolution, event(3, "assessment", "2026-11-19", { source: "Intern" })]);
      source(1, AW, [matterId(1)], "Angebotsbeleg");
      return Effect.gen(function* () {
        yield* ready;
        const unresolved = yield* readPeriodAnalysis(period);
        assert.isFalse(unresolved.rows.some(({ metric }) => metric === "leadTime"));
        const group = unresolved.candidates.find(({ metric }) => metric === "leadTime");
        assert.deepEqual(
          group?.starts.map(({ id }) => id),
          [offer.id],
        );
        const start = group?.starts[0];
        const end = group?.ends[0];
        assert.isDefined(start);
        assert.isDefined(end);
        const choice = { matterId: matterId(1), metric: "leadTime" as const, start, end };
        const selected = yield* readPeriodAnalysis({ ...period, choices: [choice] });
        const lead = selected.rows.find(({ metric }) => metric === "leadTime");
        assert.deepInclude(lead, { state: "complete", days: 106 });
        assert.strictEqual(lead?.end?.source?.label, "Sitzungsprotokoll");
        yield* NoteStore.use((store) =>
          store.update(sourcePath(1), () =>
            Result.succeed({
              set: {
                community_id: TG,
                subject: "Fremder Beleg",
              },
            }),
          ),
        );
        const failure = yield* Effect.flip(readPeriodAnalysis({ ...period, choices: [choice] }));
        assert.deepInclude(failure, { _tag: "InvalidPeriodAnalysisError", reason: "choice" });
        const current = yield* readPeriodAnalysis(period);
        assert.isFalse(JSON.stringify(current).includes("Fremder Beleg"));
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect("recomputes corrected events and rejects invalid periods and communities", () => {
    const { seed, layer } = setup();
    const original = event(1, "request", "2026-10-01");
    seed(1, [
      original,
      event(2, "request", "2026-11-01", { corrects: original.id }),
      event(3, "reply", "2026-11-04"),
    ]);
    seed(2, [
      event(1, "request", "2026-11-02"),
      event(2, "reply", "2026-11-05", { source_id: sourceId(2), source: "Ungeprüfter Ersatz" }),
    ]);
    seed(3, [
      event(1, "request", "2026-11-02", { source: "unknown" }),
      event(2, "reply", "2026-11-05"),
    ]);
    return Effect.gen(function* () {
      yield* ready;
      const { rows } = yield* readPeriodAnalysis(period);
      const replies = rows.filter(({ metric }) => metric === "reply");
      assert.deepInclude(replies[0], { state: "complete", days: 3 });
      assert.strictEqual(replies[1]?.state, "unknown");
      assert.isUndefined(replies[1]?.days);
      assert.isUndefined(replies[1]?.end?.source);
      assert.strictEqual(replies[2]?.state, "unknown");
      assert.isUndefined(replies[2]?.start?.source);
      for (const invalid of [
        { ...period, start: "2026-11-31" },
        { ...period, start: "2026-11-21" },
        { ...period, end: "2026-12-01" },
      ]) {
        const failure = yield* Effect.flip(readPeriodAnalysis(invalid));
        assert.deepInclude(failure, { _tag: "InvalidPeriodAnalysisError", reason: "period" });
      }
      const missing = yield* Effect.flip(
        readPeriodAnalysis({ ...period, communityId: communityId(999) }),
      );
      assert.deepInclude(missing, { _tag: "InvalidPeriodAnalysisError", reason: "scope" });
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "marks unmatched durations unknown at closure and open again after a recorded reopening",
    () => {
      const { seed, layer } = setup();
      seed(1, [
        event(1, "request", "2026-11-03"),
        event(2, "status_change", "2026-11-18", { status: "done" }),
        event(3, "status_change", "2026-11-21", { status: "open" }),
      ]);
      seed(2, [
        event(1, "new_date", "2026-11-09", { due_on: "2026-11-11" }),
        event(2, "partial", "2026-11-13", { remaining: "Montage" }),
        event(3, "status_change", "2026-11-24", { status: "done" }),
      ]);
      return Effect.gen(function* () {
        yield* ready;
        const replyAt = (end: string) =>
          Effect.map(readPeriodAnalysis({ ...period, end }), ({ rows }) =>
            rows.find(({ metric }) => metric === "reply"),
          );
        assert.deepInclude(yield* replyAt("2026-11-17"), { state: "open", days: 14 });
        assert.deepInclude(yield* replyAt("2026-11-18"), { state: "unknown" });
        assert.deepInclude(yield* replyAt("2026-11-21"), { state: "open", days: 18 });
        const { rows } = yield* readPeriodAnalysis(period);
        assert.deepInclude(
          rows.find(({ metric }) => metric === "fulfilment"),
          { state: "open", days: 11 },
        );
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect(
    "keeps a legacy closure at its own cutoff and reports duplicate history identities",
    () => {
      const { seed, source, layer } = setup();
      seed(1, [event(1, "request", "2026-11-03")], AW, {
        status: "done",
        done_on: "2026-11-12",
      });
      seed(2, [
        event(1, "request", "2026-11-05"),
        event(1, "request", "2026-11-06"),
        event(2, "reply", "2026-11-09", { source_id: sourceId(1) }),
      ]);
      seed(3, [event(1, "request", "2026-11-05"), event(2, "reply", "2026-11-05")]);
      source(1, AW, [matterId(3)], "Beleg für anderen Vorgang");
      return Effect.gen(function* () {
        yield* ready;
        const { rows, gaps } = yield* readPeriodAnalysis(period);
        const replies = rows.filter(({ metric }) => metric === "reply");
        assert.strictEqual(gaps, 2);
        assert.deepInclude(replies[0], { state: "unknown" });
        assert.deepInclude(replies[1], { state: "unknown" });
        assert.isUndefined(replies[1]?.start);
        assert.isUndefined(replies[1]?.end?.source);
        assert.deepInclude(replies[2], { state: "complete", days: 0 });
        const previous = yield* readPeriodAnalysis({ ...period, end: "2026-11-11" });
        assert.deepInclude(
          previous.rows.find(({ metric }) => metric === "reply"),
          { state: "open", days: 8 },
        );
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect("matches a uniquely documented pair despite a later unsupported request", () => {
    const { seed, layer } = setup();
    seed(1, [
      event(1, "request", "2026-11-01"),
      event(2, "reply", "2026-11-05"),
      event(3, "request", "2026-11-10", { source: "unknown" }),
    ]);
    return Effect.gen(function* () {
      yield* ready;
      const { rows, candidates } = yield* readPeriodAnalysis(period);
      assert.deepInclude(
        rows.find(({ metric, state }) => metric === "reply" && state === "complete"),
        { days: 4 },
      );
      assert.isFalse(candidates.some(({ metric }) => metric === "reply"));
      assert.strictEqual(
        rows.find(({ metric, state }) => metric === "reply" && state === "unknown")?.start?.id,
        "00000003",
      );
    }).pipe(Effect.provide(layer));
  });

  it.effect("rejects manual pairing if the shown evidence changed under the same entry id", () => {
    const { seed, layer } = setup();
    const offer = event(1, "note", "2026-11-03");
    const resolution = event(2, "note", "2026-11-10");
    seed(1, [offer, resolution]);
    return Effect.gen(function* () {
      yield* ready;
      const { candidates } = yield* readPeriodAnalysis(period);
      const group = candidates.find(({ metric }) => metric === "leadTime");
      const start = group?.starts[0];
      const end = group?.ends[0];
      assert.isDefined(start);
      assert.isDefined(end);
      const choice = {
        matterId: matterId(1),
        metric: "leadTime" as const,
        start,
        end,
      };
      yield* NoteStore.use((store) =>
        store.update(
          matterPath(1),
          () => Result.succeed({}),
          () => body(offer, { ...resolution, text: "Neuer Wortlaut", source: "Anderer Beleg" }),
        ),
      );
      const error = yield* Effect.flip(readPeriodAnalysis({ ...period, choices: [choice] }));
      assert.deepInclude(error, { _tag: "InvalidPeriodAnalysisError", reason: "choice" });
    }).pipe(Effect.provide(layer));
  });
});

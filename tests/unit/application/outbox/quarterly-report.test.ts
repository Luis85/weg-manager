import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  classifySourceContent,
  confirmSourceClassification,
  readSourceClassification,
  sourceList,
} from "../../../../src/application/matters";
import { NoteStore } from "../../../../src/application/notes";
import {
  previewQuarterlyReport,
  readQuarterlyFacts,
  saveQuarterlyReport,
} from "../../../../src/application/outbox/quarterly-report";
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

const COMMUNITY_PATH = "WEG Manager/Gemeinschaften/A.md";
const MATTER_PATH = `${FOLDER}/A.md`;
const SECOND_MATTER_PATH = `${FOLDER}/B.md`;
const ORIGINAL = "WEG Manager/Quellen/Intern.pdf";
const sourcePath = (n: number) => `WEG Manager/Quellen/${n}.md`;
const sourceId = (n: number) => `source-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const history = (n: number, date: string, kind = "reply") =>
  `- ${date} Interner Verlauf ${n} [kind:: ${kind}] [actor:: board] [source_id:: ${sourceId(n)}] [recorded:: 2026-12-01] [id:: 0011223${n}]`;

const matterBody = (firstDate = "2026-10-01") =>
  [
    "## Verlauf",
    history(1, firstDate),
    history(2, "2026-09-30"),
    history(3, "?"),
    history(4, "2026-12-02"),
    history(5, "2026-11-13", "assessment"),
    history(6, "2026-10-11"),
    history(7, "2026-10-15"),
    history(8, "2026-11-32"),
  ].join("\n");

const make = () => {
  const fixture = testAdapters({ today: "2026-12-01" });
  fixture.notes.seed(COMMUNITY_PATH, communityNote(101, { name: "Gemeinschaft A" }));
  fixture.notes.seed("WEG Manager/Gemeinschaften/B.md", communityNote(102));
  fixture.notes.seed(MATTER_PATH, matterNote(1, { outcome: "Interner Vorgang" }), matterBody());
  fixture.notes.seed(
    SECOND_MATTER_PATH,
    matterNote(2, { community_id: communityId(102) }),
    history(7, "2026-10-01"),
  );
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const matterIds = n === 7 ? [matterId(1), matterId(2)] : [matterId(1)];
    fixture.notes.seed(
      sourcePath(n),
      {
        schema: "weg-manager.source/v1",
        id: sourceId(n),
        subject: "Interner Quelltitel",
        community_id: AW,
        matter_ids: matterIds,
        kind: "mail",
        origin: "Interner Ursprung",
        files: [`[[${ORIGINAL}]]`],
      },
      `Sachinformation ${n}.`,
    );
  }
  fixture.files.seed(ORIGINAL);
  return {
    ...fixture,
    layer: appServicesLayer(fixture.adapters, { language: "de", developmentMode: false }),
  };
};

const reviewInformation = (n: number) =>
  Effect.gen(function* () {
    const row = (yield* sourceList).records.find(({ path }) => path === sourcePath(n));
    assert.isDefined(row);
    const { text } = yield* readSourceClassification(row);
    yield* classifySourceContent(row, text, { classification: "information", reason: "" });
    const current = yield* readSourceClassification(row);
    yield* confirmSourceClassification(row, current.text);
  });

const period = [AW, 2026, 4] as const;
const composition = {
  communityId: AW,
  year: 2026,
  quarter: 4,
  german: "Die Arbeiten gehen voran.",
  english: "The work is progressing.",
};

const readPreview = (includeCarryover = false) =>
  Effect.gen(function* () {
    const { facts } = yield* readQuarterlyFacts(...period);
    const factIds = facts
      .filter(({ carryover }) => includeCarryover || !carryover)
      .map(({ id }) => id);
    return yield* previewQuarterlyReport({ ...composition, factIds });
  });

describe("quarterly report (PBI-34)", () => {
  it.effect(
    "offers only live reviewed facts with a usable event date in the selected scope",
    () => {
      const fixture = make();
      return Effect.gen(function* () {
        yield* ready;
        yield* Effect.forEach([1, 2, 3, 4, 5, 7, 8], reviewInformation);
        const { facts } = yield* readQuarterlyFacts(...period);
        assert.deepEqual(
          facts.map(({ text, occurredOn, carryover }) => ({ text, occurredOn, carryover })),
          [
            { text: "Sachinformation 1.", occurredOn: "2026-10-01", carryover: false },
            { text: "Sachinformation 2.", occurredOn: "2026-09-30", carryover: true },
          ],
        );
        const other = yield* readQuarterlyFacts(communityId(102), 2026, 4);
        assert.isEmpty(other.facts);
        const previous = yield* readQuarterlyFacts(AW, 2026, 3);
        assert.deepEqual(
          previous.facts.map(({ text, carryover }) => ({ text, carryover })),
          [{ text: "Sachinformation 2.", carryover: false }],
        );
        for (const quarter of [0, 5, 3.5]) {
          const error = yield* Effect.flip(readQuarterlyFacts(AW, 2026, quarter));
          assert.deepInclude(error, { _tag: "InvalidOutputError", reason: "selection" });
        }
      }).pipe(Effect.provide(fixture.layer));
    },
  );

  it.effect(
    "requires both reviews of the same selected facts and writes only the shown Markdown",
    () => {
      const fixture = make();
      return Effect.gen(function* () {
        yield* ready;
        yield* reviewInformation(1);
        yield* reviewInformation(2);
        const initial = yield* readPreview();
        assert.notInclude(initial.text, "Sachinformation 2.");
        const current = yield* readPreview(true);
        const approval = { de: true, en: true, basisHash: current.basisHash };
        for (const reviews of [
          { ...approval, de: false },
          { ...approval, en: false },
          { ...approval, basisHash: initial.basisHash },
        ]) {
          const error = yield* Effect.flip(saveQuarterlyReport(current, reviews));
          assert.deepInclude(error, { _tag: "InvalidOutputError", reason: "unreviewed" });
        }
        const forged = yield* Effect.flip(
          saveQuarterlyReport({ ...current, text: "Anderer Text" }, approval),
        );
        assert.deepInclude(forged, { _tag: "InvalidOutputError", reason: "stale" });
        const oldBasis = yield* Effect.flip(
          saveQuarterlyReport(
            { ...current, basisHash: initial.basisHash },
            { ...approval, basisHash: initial.basisHash },
          ),
        );
        assert.deepInclude(oldBasis, { _tag: "InvalidOutputError", reason: "stale" });
        assert.deepEqual(fixture.files.paths(), [ORIGINAL]);
        const { path } = yield* saveQuarterlyReport(current, approval);
        const another = yield* saveQuarterlyReport(current, approval);
        assert.match(path, /^WEG Manager\/Berichte\/[^/]+\.md$/);
        assert.match(another.path, / \(2\)\.md$/);
        assert.deepEqual(fixture.files.paths(), [path, another.path, ORIGINAL].toSorted());
        const content = new TextDecoder().decode(fixture.files.bytes(path));
        assert.strictEqual(content, current.text);
        assert.include(content, "Gemeinschaft A");
        assert.include(content, "2026-Q4");
        assert.include(content, composition.german);
        assert.include(content, composition.english);
        assert.include(content, "Sachinformation 1.");
        assert.match(content, /2026-09-30[^\n]*[Üü]bertrag[^\n]*\nSachinformation 2\./);
        assert.notMatch(content, /Interner|Intern\.pdf|weg-manager\./);
      }).pipe(Effect.provide(fixture.layer));
    },
  );

  it.effect("exports only individually selected paragraphs as literal text", () => {
    const fixture = make();
    return Effect.gen(function* () {
      yield* ready;
      const text = "Sachinformation mit vier Backticks: ````.";
      const excluded = "Zweiter Abschnitt ohne Auswahl.";
      yield* NoteStore.use((store) =>
        store.update(
          sourcePath(1),
          () => Result.succeed({}),
          () => `${text}\r\n\r\n${excluded}`,
        ),
      );
      yield* reviewInformation(1);
      const { facts } = yield* readQuarterlyFacts(...period);
      assert.lengthOf(facts, 2);
      const chosen = facts.find((fact) => fact.text === text);
      assert.isDefined(chosen);
      const request = { ...composition, factIds: [chosen.id] };
      for (const invalid of [
        { ...request, english: "  " },
        { ...request, factIds: [chosen.id, chosen.id] },
        { ...request, factIds: ["unknown"] },
      ]) {
        const error = yield* Effect.flip(previewQuarterlyReport(invalid));
        assert.deepInclude(error, { _tag: "InvalidOutputError", reason: "selection" });
      }
      const preview = yield* previewQuarterlyReport(request);
      assert.deepEqual(preview.facts, [chosen]);
      assert.include(preview.text, text);
      assert.notInclude(preview.text, excluded);
      assert.match(preview.text, /^`{5}\n[\s\S]*\n`{5}\n$/);
    }).pipe(Effect.provide(fixture.layer));
  });

  it.effect("rejects stale reviews after a live date, source body or community rename", () => {
    const fixture = make();
    return Effect.gen(function* () {
      yield* ready;
      yield* reviewInformation(1);
      const current = yield* readPreview();
      const approval = { de: true, en: true, basisHash: current.basisHash };
      const assertStale = () =>
        Effect.gen(function* () {
          const error = yield* Effect.flip(saveQuarterlyReport(current, approval));
          assert.deepInclude(error, { _tag: "InvalidOutputError", reason: "stale" });
          assert.deepEqual(fixture.files.paths(), [ORIGINAL]);
        });
      const store = yield* NoteStore;
      yield* store.update(
        MATTER_PATH,
        () => Result.succeed({}),
        () => matterBody("2026-11-01"),
      );
      yield* assertStale();
      yield* store.update(
        MATTER_PATH,
        () => Result.succeed({}),
        () => matterBody(),
      );
      yield* store.update(COMMUNITY_PATH, () => Result.succeed({ set: { name: "Neuer Name" } }));
      yield* assertStale();
      yield* store.update(COMMUNITY_PATH, () =>
        Result.succeed({ set: { name: "Gemeinschaft A" } }),
      );
      yield* store.update(
        sourcePath(1),
        () => Result.succeed({}),
        () => "Ersetzte Quelle.",
      );
      yield* assertStale();
    }).pipe(Effect.provide(fixture.layer));
  });
});

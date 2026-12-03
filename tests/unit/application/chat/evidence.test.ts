import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { chatContextOptions, prepareChatPrompt } from "../../../../src/application/chat/context";
import { saveChatConversation } from "../../../../src/application/chat/conversation";
import type { ChatTurn } from "../../../../src/application/chat/types";
import {
  classifySourceContent,
  confirmSourceClassification,
  readSourceClassification,
  sourceList,
} from "../../../../src/application/matters";
import { NoteStore } from "../../../../src/application/notes";
import { testAdapters } from "../../../support/adapters";
import {
  AW,
  FOLDER,
  MANAGER,
  communityId,
  communityNote,
  contactNote,
  matterId,
  matterNote,
  ready,
} from "../../../support/matters/fixture";

const GARAGE = communityId(102);
const OUTCOME = "Verständlichen Sachstand erhalten";
const NEXT_STEP = "Nach der Rückmeldung fragen.";
const LISTING = "Der Auftrag ist am Dienstag eingegangen.";
const MATTER_PATH = FOLDER + "/Beleg.md";
const SOURCE_PATH = "WEG Manager/Quellen/Quelltext 1.md";
const sourceId = (n: number) => "source-00000000-0000-4000-8000-" + n.toString().padStart(12, "0");

const source = (n: number, matterIds = [matterId(1)]) => ({
  schema: "weg-manager.source/v1",
  id: sourceId(n),
  subject: "Beleg " + n,
  community_id: AW,
  matter_ids: matterIds,
  kind: "mail",
  origin: "Absendeadresse, die nicht übernommen wird",
  files: ["[[Quelldateien/InternerBeleg.pdf]]"],
});

const fixture = () => {
  const f = testAdapters();
  f.notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101, { name: "Gemeinschaft A" }));
  f.notes.seed("WEG Manager/Gemeinschaften/B.md", communityNote(102, { short_code: "GB" }));
  f.notes.seed("WEG Manager/Kontakte/Verwaltung.md", contactNote(201, AW, { id: MANAGER }));
  f.notes.seed(
    MATTER_PATH,
    matterNote(1, {
      outcome: OUTCOME,
      next_step: NEXT_STEP,
      due_on: "2026-12-10",
      due_checked: "confirmed",
      due_source: "Mail",
      urgency_note: "Nur interne Begründung",
      link: "InternerPfad",
    }),
    "Nur interner Vorgangstext",
  );
  f.notes.seed(FOLDER + "/Fremd.md", matterNote(2, { community_id: GARAGE }));
  f.notes.seed(SOURCE_PATH, source(1), LISTING);
  f.notes.seed("WEG Manager/Quellen/Quelltext 2.md", source(2), "Nur interner Quellenabsatz");
  f.notes.seed("WEG Manager/Quellen/Quelltext 3.md", source(3), "Ungeprüfter Quellenabsatz");
  f.notes.seed("WEG Manager/Quellen/Quelltext 4.md", source(4, [matterId(2)]), "Fremder Bezug");
  return {
    ...f,
    layer: appServicesLayer(f.adapters, { language: "de", developmentMode: false }),
  };
};

const classifyText = (n: number, classification: "information" | "assessment") =>
  Effect.gen(function* () {
    const row = (yield* sourceList).records.find(({ id }) => id === sourceId(n));
    assert.isDefined(row);
    const { text } = yield* readSourceClassification(row);
    yield* classifySourceContent(row, text, { classification, reason: "" });
    if (classification === "information") {
      const { text: classified } = yield* readSourceClassification(row);
      yield* confirmSourceClassification(row, classified);
    }
  });

const prompt = {
  communityId: AW,
  prompt: "  Was ist zum Beleg bekannt?  ",
  contextIds: [matterId(1), sourceId(1)],
  history: [],
};
const turn = (options?: Partial<ChatTurn>): ChatTurn => ({
  communityId: AW,
  prompt: "Worauf verweist dieser Beleg?",
  answer: "Der Beleg nennt einen Eingangstermin.\n\n## Falscher Abschnitt\n```",
  contextIds: [matterId(1), sourceId(1)],
  stamp: "2026-12-03T11:15:00.000Z",
  status: "cancelled",
  ...options,
});

describe("chat context evidence", () => {
  it.effect("selects only same-community matters and reviewed factual source text", () => {
    const f = fixture();
    return Effect.gen(function* () {
      yield* ready;
      yield* classifyText(1, "information");
      yield* classifyText(2, "assessment");
      const options = yield* chatContextOptions(AW);
      assert.deepEqual(options, [
        { id: matterId(1), title: OUTCOME, kind: "matter" },
        { id: sourceId(1), title: "Beleg 1", kind: "source" },
      ]);
      const preview = yield* prepareChatPrompt(prompt);
      assert.strictEqual(preview.prompt, prompt.prompt.trim());
      assert.strictEqual(preview.communityName, "Gemeinschaft A");
      assert.deepEqual(
        preview.context.map(({ text }) => text),
        [
          "Thema: Beleuchtung\nBearbeitungsstand: offen\nNächster Schritt: " +
            NEXT_STEP +
            "\nBis wann: 2026-12-10",
          LISTING,
        ],
      );
      assert.notInclude(JSON.stringify(preview), "InternerBeleg");
      assert.notInclude(JSON.stringify(preview), "Nur interner");
      assert.match(preview.basis, /^[a-f0-9]{64}$/u);
      assert.strictEqual((yield* prepareChatPrompt(prompt)).basis, preview.basis);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("rechecks source proofs and matter community against live notes", () => {
    const f = fixture();
    return Effect.gen(function* () {
      yield* ready;
      yield* classifyText(1, "information");
      const original = yield* prepareChatPrompt(prompt);
      f.notes.seed(MATTER_PATH, matterNote(1, { next_step: "Neuer Schritt" }));
      const edited = yield* prepareChatPrompt(prompt);
      assert.notStrictEqual(edited.basis, original.basis);
      const continued = { ...prompt, contextIds: [], history: [turn()] };
      assert.deepEqual((yield* prepareChatPrompt(continued)).history, continued.history);
      const store = yield* NoteStore;
      yield* store.update(
        SOURCE_PATH,
        () => Result.succeed({}),
        () => "Nach der Freigabe geändert",
      );
      assert.deepInclude(yield* Effect.flip(prepareChatPrompt(prompt)), { reason: "scope" });
      assert.deepInclude(yield* Effect.flip(prepareChatPrompt(continued)), { reason: "scope" });
      f.notes.seed(MATTER_PATH, matterNote(1, { community_id: GARAGE }));
      assert.isEmpty(yield* chatContextOptions(AW));
      assert.deepInclude(yield* Effect.flip(chatContextOptions(communityId(299))), {
        reason: "scope",
      });
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("rejects duplicated, cross-community and over-limit context and history", () => {
    const f = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const base = { ...prompt, contextIds: [] };
      yield* prepareChatPrompt(base);
      const invalid = [
        { ...base, contextIds: [matterId(2)] },
        { ...base, contextIds: [matterId(1), matterId(1)] },
        { ...base, contextIds: Array.from({ length: 6 }, (_value, n) => matterId(n)) },
        { ...base, history: [turn({ communityId: GARAGE })] },
        { ...base, history: Array.from({ length: 10 }, () => turn()) },
        { ...base, history: [turn({ stamp: "2026-12-03" })] },
        { ...base, history: [turn({ answer: "x".repeat(12_001) })] },
        { ...base, history: [turn({ contextIds: [MANAGER] })] },
        { ...base, prompt: " " },
        { ...base, prompt: "x".repeat(4_001) },
      ];
      for (const input of invalid)
        assert.isTrue(Result.isFailure(yield* Effect.result(prepareChatPrompt(input))));
    }).pipe(Effect.provide(f.layer));
  });

  it.effect(
    "bounds the exact disclosed source excerpt without splitting a Unicode character",
    () => {
      const f = fixture();
      const prefix = "A".repeat(3_999);
      f.notes.seed(SOURCE_PATH, source(1), prefix + "💡Unübertragen");
      return Effect.gen(function* () {
        yield* ready;
        yield* classifyText(1, "information");
        const preview = yield* prepareChatPrompt({ ...prompt, contextIds: [sourceId(1)] });
        assert.strictEqual(preview.context[0]?.text, prefix);
      }).pipe(Effect.provide(f.layer));
    },
  );
});

describe("explicit chat conversation save", () => {
  it.effect("stores the scoped references, partial response and inert Markdown content", () => {
    const f = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const notes = yield* NoteStore;
      const existing = (yield* notes.list).length;
      const record = yield* saveChatConversation({ communityId: AW, turns: [turn()] });
      assert.match(record.path, /^WEG Manager\/KI-Gespräche\/KI-Gespräch/u);
      assert.deepInclude(record.frontmatter, {
        schema: "weg-manager.conversation/v1",
        community_id: AW,
        matter_ids: [matterId(1)],
        source_ids: [sourceId(1)],
      });
      const body = yield* notes.readBody(record.path);
      assert.include(body, "2026-12-03T11:15:00.000Z");
      assert.include(body, "Abgebrochen");
      assert.include(body, "    ## Falscher Abschnitt");
      assert.include(body, "    ```");
      assert.notInclude(body, "\n## Falscher Abschnitt");
      assert.strictEqual((yield* notes.list).length, existing + 1);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("rejects empty turns and histories from a different community", () => {
    const f = fixture();
    return Effect.gen(function* () {
      yield* ready;
      assert.deepInclude(yield* Effect.flip(saveChatConversation({ communityId: AW, turns: [] })), {
        reason: "save",
      });
      assert.deepInclude(
        yield* Effect.flip(
          saveChatConversation({ communityId: AW, turns: [turn({ communityId: GARAGE })] }),
        ),
        { reason: "save" },
      );
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("saves an unanswered stopped prompt without empty reference properties", () => {
    const f = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const record = yield* saveChatConversation({
        communityId: AW,
        turns: [turn({ answer: "", contextIds: [] })],
      });
      assert.notProperty(record.frontmatter, "matter_ids");
      assert.notProperty(record.frontmatter, "source_ids");
      const body = yield* (yield* NoteStore).readBody(record.path);
      assert.include(body, turn().prompt);
      assert.notInclude(body, "### Antwort");
    }).pipe(Effect.provide(f.layer));
  });
});

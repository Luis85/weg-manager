import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  classifySourceContent,
  confirmSourceClassification,
  matterList,
  readSourceClassification,
  sourceList,
} from "../../../../src/application/matters";
import {
  applyTextRemoval,
  readTextRemoval,
} from "../../../../src/application/matters/private-text-removal";
import { NoteStore } from "../../../../src/application/notes";
import { parseHistory } from "../../../../src/domain/matters";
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

const MATTER_PATH = `${FOLDER}/Dach.md`;
const SOURCE_PATH = "WEG Manager/Quellen/Posteingang.md";
const CARD_PATH = "WEG Manager/Entscheidungen/Dach.md";
const DISPATCH_PATH = "WEG Manager/Versandnachweise/Dach.md";
const FOREIGN_PATH = "WEG Manager/Versandnachweise/Unbeteiligt.md";
const SOURCE_ID = "source-00000000-0000-4000-8000-000000000001";
const SOURCE_TEXT = "Kopf\r\nvertraulicher Name\r\nAbschluss\r\n";
const ORIGINAL_HISTORY =
  "- 2026-11-30 Privat und Termin [kind:: note] [actor:: board] [recorded:: 2026-11-30] [id:: b0000001]";
const HISTORY_TEXT = `Vorher\r\n\r\n## Verlauf\r\n\r\n${ORIGINAL_HISTORY}\r\n- ? Korrektur [kind:: note] [actor:: board] [corrects:: b0000001] [recorded:: 2026-11-30] [id:: b0000002]\r\n\r\n## Mehr\r\nPrivat an anderer Stelle\r\n`;
const REMOVE = { decision: "remove", reason: "unnecessary", confirmed: true } as const;
const SOURCE_SELECTION = { start: 5, end: 24 };

const seedReferences = (notes: ReturnType<typeof testAdapters>["notes"]) => {
  notes.seed(CARD_PATH, {
    schema: "weg-manager.decision-card/v1",
    id: "decision-card-00000000-0000-4000-8000-000000000001",
    community_id: AW,
    context_source_ids: [SOURCE_ID],
  });
  notes.seed("WEG Manager/Entscheidungen/Fremder Vorgang.md", {
    schema: "weg-manager.decision-card/v1",
    id: "decision-card-00000000-0000-4000-8000-000000000002",
    community_id: "community-00000000-0000-4000-8000-000000000102",
    context_source_ids: [SOURCE_ID],
  });
  notes.seed(DISPATCH_PATH, {
    schema: "weg-manager.dispatch/v1",
    id: "dispatch-00000000-0000-4000-8000-000000000001",
    community_id: AW,
    matter_ids: [matterId(5)],
  });
  notes.seed(FOREIGN_PATH, {
    schema: "weg-manager.dispatch/v1",
    id: "dispatch-00000000-0000-4000-8000-000000000002",
    community_id: AW,
    matter_ids: [matterId(6)],
  });
};

const fixture = ({ race = false } = {}) => {
  const { adapters, notes } = testAdapters();
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101, { short_code: "AW" }));
  notes.seed(MATTER_PATH, matterNote(5), HISTORY_TEXT);
  notes.seed(
    SOURCE_PATH,
    {
      schema: "weg-manager.source/v1",
      id: SOURCE_ID,
      community_id: AW,
      matter_ids: [matterId(5)],
      subject: "Posteingang",
      origin: "Portal",
      kind: "portal",
      portal_reviewed_on: "2026-11-28",
      files: ["[[Unterlage.pdf]]"],
      extra: "eigener Inhalt",
    },
    SOURCE_TEXT,
  );
  seedReferences(notes);
  const liveRace = Layer.effect(
    NoteStore,
    Effect.map(NoteStore, (base) =>
      NoteStore.of({
        ...base,
        update: (path, change, body) => {
          if (path !== SOURCE_PATH || body === undefined) return base.update(path, change, body);
          return Effect.andThen(
            base.update(
              path,
              () => Result.succeed({}),
              (current) => current + "Fremdänderung.",
            ),
            base.update(path, change, body),
          );
        },
      }),
    ),
  ).pipe(Layer.provide(notes.layer));
  return {
    notes,
    layer: appServicesLayer(
      { ...adapters, noteStore: race ? liveRace : adapters.noteStore },
      { language: "de", developmentMode: false },
    ),
  };
};

const firstSource = Effect.map(sourceList, ({ records }) => {
  const [source] = records;
  assert.isDefined(source);
  return source;
});

const firstMatter = Effect.map(matterList, ({ records }) => {
  const [matter] = records;
  assert.isDefined(matter);
  return matter;
});

const audit = (value: unknown) => {
  assert.isArray(value);
  const [event] = value as readonly unknown[];
  if (typeof event !== "string") throw new Error("The retention entry is missing.");
  const decoded: unknown = JSON.parse(event);
  return decoded;
};

describe("controlled removal of private text (PBI-27)", () => {
  it.effect("lists local handovers only when their community and focus match the selection", () => {
    const f = fixture();
    const sameFocus = "WEG Manager/Übergaben/Aktuelle Übergabe.md";
    const handover = {
      schema: "weg-manager.handover/v1",
      id: "handover-00000000-0000-4000-8000-000000000001",
      community_ids: [AW],
      focus_1_matter_id: matterId(5),
    };
    f.notes.seed(sameFocus, handover);
    f.notes.seed("WEG Manager/Übergaben/Anderer Schwerpunkt.md", {
      ...handover,
      id: "handover-00000000-0000-4000-8000-000000000002",
      focus_1_matter_id: matterId(6),
    });
    f.notes.seed("WEG Manager/Übergaben/Fremder Bereich.md", {
      ...handover,
      id: "handover-00000000-0000-4000-8000-000000000003",
      community_ids: [],
    });
    return Effect.gen(function* () {
      yield* ready;
      const source = yield* firstSource;
      const { references } = yield* readTextRemoval({ kind: "source-text", source });
      assert.deepEqual(
        references.filter(({ path }) => path.includes("/Übergaben/")),
        [{ kind: "copy", path: sameFocus }],
      );
    }).pipe(Effect.provide(f.layer));
  });

  it.effect(
    "previews plugin references and copies, removes only the confirmed source selection and invalidates prior reviews",
    () => {
      const f = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const source = yield* firstSource;
        const first = yield* readSourceClassification(source);
        yield* classifySourceContent(source, first.text, {
          classification: "information",
          reason: "",
        });
        const classified = yield* readSourceClassification(source);
        yield* confirmSourceClassification(source, classified.text);
        const target = yield* readTextRemoval({ kind: "source-text", source });
        assert.strictEqual(target.text, "Kopf\nvertraulicher Name\nAbschluss\n");
        assert.sameDeepMembers(target.references, [
          { kind: "reference", path: MATTER_PATH },
          { kind: "reference", path: CARD_PATH },
          { kind: "copy", path: DISPATCH_PATH },
        ]);
        yield* applyTextRemoval(target, { ...REMOVE, selection: SOURCE_SELECTION });
        assert.strictEqual(f.notes.body(SOURCE_PATH), "Kopf\r\nAbschluss\r\n");
        const { frontmatter } = yield* stored(SOURCE_PATH);
        assert.deepInclude(frontmatter, { files: ["[[Unterlage.pdf]]"], extra: "eigener Inhalt" });
        assert.notProperty(frontmatter, "portal_reviewed_on");
        assert.strictEqual(
          (yield* readSourceClassification(yield* firstSource)).text.state,
          "stale",
        );
        assert.deepInclude(audit(frontmatter["retention_history"]), {
          target: "source-text",
          decision: "remove",
          reason: "unnecessary",
        });
        assert.notInclude(JSON.stringify(frontmatter["retention_history"]), "vertraulich");
      }).pipe(Effect.provide(f.layer));
    },
  );

  it.effect(
    "keeps the history id and linked correction and records a neutral decision when a selection is retained",
    () => {
      const f = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const matter = yield* firstMatter;
        const target = { kind: "history-text", matter, entryId: "b0000001" } as const;
        const preview = yield* readTextRemoval(target);
        assert.strictEqual(preview.text, "Privat und Termin");
        assert.includeDeepMembers(preview.references, [
          { kind: "reference", path: MATTER_PATH },
          { kind: "copy", path: DISPATCH_PATH },
        ]);
        yield* applyTextRemoval(preview, {
          decision: "retain",
          reason: "required",
          confirmed: true,
        });
        assert.strictEqual(f.notes.body(MATTER_PATH), HISTORY_TEXT);
        const saved = (yield* stored(MATTER_PATH)).frontmatter["retention_history"];
        assert.deepInclude(audit(saved), {
          target: "history-text",
          decision: "retain",
          reason: "required",
          entry_id: "b0000001",
        });
        const current = yield* readTextRemoval(target);
        yield* applyTextRemoval(current, { ...REMOVE, selection: { start: 0, end: 7 } });
        const actual = f.notes.body(MATTER_PATH) ?? "";
        assert.strictEqual(actual, HISTORY_TEXT.replace("Privat und Termin", "und Termin"));
        assert.deepInclude(parseHistory(actual)[1], { kind: "entry" });
        assert.include(actual, "[corrects:: b0000001]");
      }).pipe(Effect.provide(f.layer));
    },
  );

  it.effect("refuses a stale plan when an edit reaches the note during its atomic save", () => {
    const f = fixture({ race: true });
    return Effect.gen(function* () {
      yield* ready;
      const preview = yield* readTextRemoval({ kind: "source-text", source: yield* firstSource });
      const error = yield* Effect.flip(
        applyTextRemoval(preview, { ...REMOVE, selection: SOURCE_SELECTION }),
      );
      assert.deepInclude(error, { _tag: "InvalidRetentionDecisionError", reason: "stale" });
      assert.strictEqual(f.notes.body(SOURCE_PATH), SOURCE_TEXT + "Fremdänderung.");
      assert.notProperty((yield* stored(SOURCE_PATH)).frontmatter, "retention_history");
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("requires a fresh preview when a related local output appears", () => {
    const f = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const target = { kind: "source-text", source: yield* firstSource } as const;
      const preview = yield* readTextRemoval(target);
      const newOutput = "WEG Manager/Nachrichtenbündel/Dach.md";
      f.notes.seed(newOutput, {
        schema: "weg-manager.message-bundle/v1",
        id: "message-bundle-00000000-0000-4000-8000-000000000001",
        community_id: AW,
        matter_ids: [matterId(5)],
      });
      const error = yield* Effect.flip(
        applyTextRemoval(preview, { ...REMOVE, selection: SOURCE_SELECTION }),
      );
      assert.deepInclude(error, { _tag: "InvalidRetentionDecisionError", reason: "stale" });
      assert.strictEqual(f.notes.body(SOURCE_PATH), SOURCE_TEXT);
      const current = yield* readTextRemoval(target);
      assert.includeDeepMembers(current.references, [{ kind: "copy", path: newOutput }]);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("refuses unconfirmed and empty removals without changing the note", () => {
    const f = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const preview = yield* readTextRemoval({ kind: "source-text", source: yield* firstSource });
      for (const edit of [
        { ...REMOVE, confirmed: false, selection: SOURCE_SELECTION },
        { ...REMOVE, selection: { start: 0, end: 0 } },
        REMOVE,
      ]) {
        const error = yield* Effect.flip(applyTextRemoval(preview, edit));
        assert.deepInclude(error, { _tag: "InvalidRetentionDecisionError", reason: "invalid" });
      }
      assert.strictEqual(f.notes.body(SOURCE_PATH), SOURCE_TEXT);
      assert.notProperty((yield* stored(SOURCE_PATH)).frontmatter, "retention_history");
    }).pipe(Effect.provide(f.layer));
  });
});

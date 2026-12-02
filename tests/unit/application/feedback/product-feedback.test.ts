import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  appendReassessment,
  copyProductFeedback,
  createProductFeedback,
  previewProductFeedback,
  productFeedbackList,
  updateProductFeedback,
} from "../../../../src/application/feedback";
import { NoteStore } from "../../../../src/application/notes";
import { testAdapters } from "../../../support/adapters";
import { ready } from "../../../support/matters/fixture";

const ID = "product-feedback-00000000-0000-4000-8000-000000000001";
const OTHER = "product-feedback-00000000-0000-4000-8000-000000000002";
const PATH = "WEG Manager/Produktfeedback/Wochenarbeit.md";
const input = {
  flow: "Wochenarbeit",
  observation: "Interne Beobachtung aus dem Vault",
  expectation: "Der Schritt bleibt geöffnet.",
  impact: "Der Schritt wurde erneut gestartet.",
  version: "0.4.0",
  external_ref: "",
};
const draft = "Ein Prüfschritt schließt vorzeitig. Bei erneutem Öffnen geht die Auswahl verloren.";

const fixture = () => {
  const { adapters, notes, clipboard } = testAdapters();
  const frontmatter = { schema: "weg-manager.product-feedback/v1", id: ID, ...input };
  notes.seed(PATH, { ...frontmatter, local_note: "unowned field" }, "Lokale Notiz");
  notes.seed("WEG Manager/Produktfeedback/Lage.md", { ...frontmatter, id: OTHER, flow: "Lage" });
  return {
    clipboard,
    layer: appServicesLayer(adapters, { language: "de", developmentMode: false }),
  };
};

const savedRow = Effect.gen(function* () {
  const row = (yield* productFeedbackList).records.find(({ id }) => id === ID);
  assert.isDefined(row);
  return row;
});

describe("product feedback (PBI-37)", () => {
  it.effect("creates only complete local feedback and accepts a manual reporting link", () => {
    const { layer } = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const blank = yield* Effect.flip(createProductFeedback({ ...input, impact: "  " }));
      assert.strictEqual(blank._tag, "InvalidProductFeedbackError");
      for (const external_ref of ["javascript:alert(1)", "https://name:secret@example.test/"]) {
        const unsafe = yield* Effect.flip(createProductFeedback({ ...input, external_ref }));
        assert.strictEqual(unsafe._tag, "InvalidProductFeedbackError");
      }
      const created = yield* createProductFeedback({
        ...input,
        flow: "  Lagecheck  ",
        external_ref: "https://example.test/feedback/1",
      });
      assert.strictEqual(created.path, "WEG Manager/Produktfeedback/Lagecheck.md");
      assert.include(created.frontmatter, {
        schema: "weg-manager.product-feedback/v1",
        flow: "Lagecheck",
        impact: input.impact,
        external_ref: "https://example.test/feedback/1",
      });
      assert.property(created.frontmatter, "id");
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "appends reassessments to the same observation and preserves live outside edits",
    () => {
      const { layer } = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const row = yield* savedRow;
        const store = yield* NoteStore;
        yield* store.update(PATH, () => Result.succeed({ set: { impact: "Extern ergänzt" } }));
        yield* appendReassessment(row, { version: "0.5.0", text: "Erneut geprüft." });
        yield* updateProductFeedback(row, {
          ...input,
          external_ref: "https://example.test/issues/1",
        });
        yield* appendReassessment(row, { version: "0.5.1", text: "Weiterhin nachvollziehbar." });
        const { frontmatter } = yield* store.read(PATH);
        assert.deepEqual(frontmatter.reassessments, [
          "0.5.0\nErneut geprüft.",
          "0.5.1\nWeiterhin nachvollziehbar.",
        ]);
        assert.include(frontmatter, {
          id: ID,
          observation: input.observation,
          impact: "Extern ergänzt",
          external_ref: "https://example.test/issues/1",
          local_note: "unowned field",
        });
        assert.strictEqual(yield* store.readBody(PATH), "Lokale Notiz");
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect("keeps malformed reassessment history untouched and refuses a changed identity", () => {
    const { layer } = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const row = yield* savedRow;
      const invalid = yield* Effect.flip(appendReassessment(row, { version: "", text: "" }));
      assert.deepInclude(invalid, { _tag: "InvalidReassessmentError", reason: "field" });
      const store = yield* NoteStore;
      yield* store.update(PATH, () => Result.succeed({ set: { reassessments: ["broken"] } }));
      const review = { version: "0.5.0", text: "Erneut geprüft." };
      const malformed = yield* Effect.flip(appendReassessment(row, review));
      assert.deepInclude(malformed, { _tag: "InvalidReassessmentError", reason: "history" });
      assert.deepEqual((yield* store.read(PATH)).frontmatter.reassessments, ["broken"]);
      yield* store.update(PATH, () => Result.succeed({ set: { id: OTHER } }));
      const changed = yield* Effect.flip(appendReassessment(row, review));
      assert.oneOf(changed._tag, ["NoteWriteRefusedError", "NoteNotFoundError"]);
      assert.deepEqual((yield* store.read(PATH)).frontmatter.reassessments, ["broken"]);
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "copies only a separately written draft approved for this record and exact text",
    () => {
      const { clipboard, layer } = fixture();
      return Effect.gen(function* () {
        yield* ready;
        const row = yield* savedRow;
        const empty = yield* Effect.flip(previewProductFeedback(row, " "));
        assert.strictEqual(empty._tag, "InvalidFeedbackHandoffError");
        const preview = yield* previewProductFeedback(row, draft);
        assert.deepInclude(preview, { id: ID, text: draft });
        const missing = yield* Effect.flip(copyProductFeedback(preview, undefined));
        assert.strictEqual(missing._tag, "InvalidFeedbackHandoffError");
        const edited = yield* previewProductFeedback(row, `${draft}\nErgänzung`);
        const staleEdit = yield* Effect.flip(copyProductFeedback(edited, preview.fingerprint));
        assert.strictEqual(staleEdit._tag, "InvalidFeedbackHandoffError");
        const staleId = yield* Effect.flip(
          copyProductFeedback({ ...preview, id: OTHER }, preview.fingerprint),
        );
        assert.strictEqual(staleId._tag, "InvalidFeedbackHandoffError");
        assert.deepEqual(clipboard.writes(), []);
        yield* copyProductFeedback(preview, preview.fingerprint);
        assert.deepEqual(clipboard.writes(), [draft]);
      }).pipe(Effect.provide(layer));
    },
  );
});

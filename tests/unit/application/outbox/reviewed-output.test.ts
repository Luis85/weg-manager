import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Result } from "effect";
import { vi } from "vitest";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { NoteStore } from "../../../../src/application/notes";
import { previewOutput } from "../../../../src/application/outbox/output-preview";
import {
  copyReviewedOutput,
  saveReviewedOutput,
} from "../../../../src/application/outbox/output-snapshots";
import { testAdapters } from "../../../support/adapters";
import { AW, MANAGER, matterId } from "../../../support/matters/fixture";

const optionReader = vi.hoisted(() => ({
  read: vi.fn<typeof import("../../../../src/application/outbox/output-scope").readOutputOptions>(),
}));
vi.mock("../../../../src/application/outbox/output-scope", () => ({
  readOutputOptions: optionReader.read,
}));

const PATH = "WEG Manager/Quellen/Beleg.pdf";
const OTHER = "WEG Manager/Quellen/Andere.pdf";
const SECTION = `${matterId(1)}/status`;
const request = {
  anchorId: matterId(1),
  audience: { kind: "manager", contactId: MANAGER },
  matterIds: [matterId(1)],
  sectionIds: [SECTION],
  attachmentPaths: [PATH],
} as const;

const withLaggingList = (base: ReturnType<typeof testAdapters>["adapters"]["noteStore"]) =>
  Layer.effect(
    NoteStore,
    Effect.map(NoteStore, (notes) => NoteStore.of({ ...notes, list: Effect.succeed([]) })),
  ).pipe(Layer.provide(base));

const fixture = (lagging = false) => {
  const { adapters, clipboard, notes } = testAdapters();
  const scope = {
    communityId: AW,
    communityLabel: "Hof",
    recipientLabel: "Verwaltung",
    asOf: "2026-12-01" as const,
    sections: [
      { id: SECTION, label: "Sachstand", text: "Noch offen.", proof: "source-proof" },
      { id: "unselected", label: "Unselected", text: "Selected elsewhere." },
    ],
    attachments: [
      { path: PATH, name: "Beleg.pdf", proof: "first-digest" },
      { path: OTHER, name: "Andere.pdf", proof: "other-digest" },
    ],
  };
  optionReader.read.mockImplementation(() => Effect.sync(() => ({ ...scope })));
  return {
    layer: appServicesLayer(
      lagging ? { ...adapters, noteStore: withLaggingList(adapters.noteStore) } : adapters,
      { language: "de", developmentMode: false },
    ),
    notes,
    clipboard,
    scope,
  };
};

describe("saving and copying reviewed output (PBI-28)", () => {
  it.effect("refuses an empty selection even when the scope offers eligible content", () => {
    const f = fixture();
    return Effect.gen(function* () {
      const error = yield* Effect.flip(
        previewOutput({ ...request, sectionIds: [], attachmentPaths: [] }),
      );
      assert.deepInclude(error, { _tag: "InvalidOutputError", reason: "selection" });
      assert.deepEqual(f.clipboard.writes(), []);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect(
    "saves just the selected text and original, replays the same note, and copies exactly the reviewed body",
    () => {
      const f = fixture();
      return Effect.gen(function* () {
        const preview = yield* previewOutput(request);
        assert.deepEqual(
          preview.attachments.map(({ path }) => path),
          [PATH],
        );
        assert.notInclude(preview.text, "Selected elsewhere.");
        assert.notInclude(preview.text, "Beleg.pdf");
        const unconfirmed = yield* Effect.flip(saveReviewedOutput(preview, false));
        assert.deepInclude(unconfirmed, { _tag: "InvalidOutputError", reason: "unreviewed" });

        const saved = yield* saveReviewedOutput(preview, true);
        const replay = yield* saveReviewedOutput(preview, true);
        assert.strictEqual(replay.path, saved.path);
        assert.deepInclude(saved.frontmatter, {
          schema: "weg-manager.output/v1",
          id: preview.id,
          community_id: AW,
          audience: "manager",
          recipient_id: MANAGER,
          section_ids: [SECTION],
          attachment_paths: [PATH],
          basis_hash: preview.basisHash,
        });
        assert.lengthOf(yield* NoteStore.use((store) => store.list), 1);
        assert.strictEqual(yield* copyReviewedOutput(preview, saved), preview.text);
        assert.deepEqual(f.clipboard.writes(), [preview.text]);
      }).pipe(Effect.provide(f.layer));
    },
  );

  it.effect("rejects stale reviewed bytes and tampered saved text before any copy", () => {
    const f = fixture();
    return Effect.gen(function* () {
      const preview = yield* previewOutput(request);
      const saved = yield* saveReviewedOutput(preview, true);
      f.scope.attachments[0] = { path: PATH, name: "Beleg.pdf", proof: "changed-digest" };
      assert.deepInclude(yield* Effect.flip(copyReviewedOutput(preview, saved)), {
        _tag: "InvalidOutputError",
        reason: "stale",
      });
      f.scope.attachments[0] = { path: PATH, name: "Beleg.pdf", proof: "first-digest" };
      yield* NoteStore.use((store) =>
        store.update(
          saved.path,
          () => Result.succeed({}),
          () => "<script>changed</script>",
        ),
      );
      assert.deepInclude(yield* Effect.flip(copyReviewedOutput(preview, saved)), {
        _tag: "InvalidOutputError",
        reason: "stale",
      });
      assert.deepEqual(f.clipboard.writes(), []);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("checks the stored body after a change during live scope validation", () => {
    const f = fixture();
    return Effect.gen(function* () {
      const preview = yield* previewOutput(request);
      const saved = yield* saveReviewedOutput(preview, true);
      optionReader.read.mockImplementationOnce(() =>
        NoteStore.use((store) =>
          store.update(
            saved.path,
            () => Result.succeed({}),
            () => "Lokal geänderter Ausgabestand.",
          ),
        ).pipe(Effect.orDie, Effect.as(f.scope)),
      );

      const error = yield* Effect.flip(copyReviewedOutput(preview, saved));
      assert.deepInclude(error, {
        _tag: "InvalidOutputError",
        reason: "stale",
      });
      assert.deepEqual(f.clipboard.writes(), []);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect(
    "rejects unavailable selections and a recipient switch between the preview and save",
    () => {
      const f = fixture();
      return Effect.gen(function* () {
        assert.deepInclude(
          yield* Effect.flip(previewOutput({ ...request, attachmentPaths: [PATH, "Other"] })),
          {
            _tag: "InvalidOutputError",
            reason: "selection",
          },
        );
        const preview = yield* previewOutput(request);
        f.scope.recipientLabel = "Geänderter Kontakt";
        assert.deepInclude(yield* Effect.flip(saveReviewedOutput(preview, true)), {
          _tag: "InvalidOutputError",
          reason: "stale",
        });
        assert.deepEqual(yield* NoteStore.use((store) => store.list), []);
      }).pipe(Effect.provide(f.layer));
    },
  );

  it.effect(
    "keeps one owner output during delayed indexing and records only the attachment selection",
    () => {
      const f = fixture(true);
      return Effect.gen(function* () {
        const preview = yield* previewOutput({
          ...request,
          audience: { kind: "owners" },
          sectionIds: [],
        });
        const saved = yield* saveReviewedOutput(preview, true);
        assert.deepInclude(saved.frontmatter, { audience: "owners", attachment_paths: [PATH] });
        assert.notProperty(saved.frontmatter, "recipient_id");
        assert.notProperty(saved.frontmatter, "section_ids");
        assert.strictEqual((yield* saveReviewedOutput(preview, true)).path, saved.path);
        assert.strictEqual(yield* copyReviewedOutput(preview, saved), preview.text);
        assert.deepEqual(f.clipboard.writes(), [preview.text]);
      }).pipe(Effect.provide(f.layer));
    },
  );

  it.effect("checks the saved identity, metadata and presence before copying", () => {
    const f = fixture();
    return Effect.gen(function* () {
      const preview = yield* previewOutput({ ...request, attachmentPaths: [] });
      const idOnly = { path: "Phantom.md", frontmatter: { id: preview.id } };
      assert.deepInclude(yield* Effect.flip(copyReviewedOutput(preview, idOnly)), {
        _tag: "InvalidOutputError",
        reason: "unreviewed",
      });
      const saved = yield* saveReviewedOutput(preview, true);
      assert.notProperty(saved.frontmatter, "attachment_paths");
      assert.deepInclude(
        yield* Effect.flip(copyReviewedOutput(preview, { ...saved, frontmatter: {} })),
        {
          _tag: "InvalidOutputError",
          reason: "unreviewed",
        },
      );
      yield* NoteStore.use((store) =>
        store.update(saved.path, () =>
          Result.succeed({ set: { recipient_label: "Anderer Empfänger" } }),
        ),
      );
      assert.deepInclude(yield* Effect.flip(copyReviewedOutput(preview, saved)), {
        _tag: "InvalidOutputError",
        reason: "stale",
      });
      assert.deepEqual(f.clipboard.writes(), []);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect(
    "refuses ambiguous scope candidates, an invalid preview id and duplicate saved IDs",
    () => {
      const f = fixture();
      return Effect.gen(function* () {
        const duplicate = { id: SECTION, label: "Same selector", text: "Other content." };
        f.scope.sections.push(duplicate);
        assert.deepInclude(yield* Effect.flip(previewOutput(request)), {
          _tag: "InvalidOutputError",
          reason: "selection",
        });
        f.scope.sections.pop();
        const preview = yield* previewOutput(request);
        assert.deepInclude(
          yield* Effect.flip(saveReviewedOutput({ ...preview, id: "unknown" }, true)),
          {
            _tag: "InvalidOutputError",
            reason: "selection",
          },
        );
        const saved = yield* saveReviewedOutput(preview, true);
        f.notes.seed("Duplicate.md", saved.frontmatter, preview.text);
        assert.deepInclude(yield* Effect.flip(copyReviewedOutput(preview, saved)), {
          _tag: "InvalidOutputError",
          reason: "stale",
        });
        assert.deepEqual(f.clipboard.writes(), []);
      }).pipe(Effect.provide(f.layer));
    },
  );
});

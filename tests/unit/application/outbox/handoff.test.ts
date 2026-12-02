import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import { unzipSync } from "fflate";
import { createHash } from "node:crypto";
import { vi } from "vitest";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { NoteStore, rebuildNoteIndex } from "../../../../src/application/notes";
import { InvalidOutputError } from "../../../../src/application/outbox/errors";
import { exportHandoff, readHandoffChoices } from "../../../../src/application/outbox/handoff";
import { previewOutput } from "../../../../src/application/outbox/output-preview";
import { saveReviewedOutput } from "../../../../src/application/outbox/output-snapshots";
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
} from "../../../support/matters/fixture";

const options = vi.hoisted(() => ({
  read: vi.fn<typeof import("../../../../src/application/outbox/output-scope").readOutputOptions>(),
}));
vi.mock("../../../../src/application/outbox/output-scope", () => ({
  readOutputOptions: options.read,
}));

const ANCHOR = matterId(1);
const ORIGINAL = "WEG Manager/Quellen/Geprüfter Beleg.pdf";
const OTHER = "WEG Manager/Quellen/Andere.pdf";
const BYTES = Uint8Array.of(12, 21, 42);
const SECTION = `${ANCHOR}/next-step`;
const request = {
  anchorId: ANCHOR,
  audience: { kind: "manager", contactId: MANAGER },
  matterIds: [ANCHOR],
  sectionIds: [SECTION],
  attachmentPaths: [ORIGINAL],
} as const;

const fixture = (rootFolder = "WEG Manager") => {
  const { adapters, notes, files } = testAdapters({ store: { initial: { rootFolder } } });
  notes.seed("WEG Manager/Gemeinschaften/Haus.md", communityNote(101));
  notes.seed(
    "WEG Manager/Kontakte/Verwaltung.md",
    contactNote(201, AW, { roles: [`${AW}:manager`] }),
  );
  notes.seed(`${FOLDER}/Haus.md`, matterNote(1));
  notes.seed(`${FOLDER}/Hof.md`, matterNote(2));
  files.seed(ORIGINAL, BYTES);
  files.seed(OTHER, Uint8Array.of(99));
  const scope = {
    communityId: AW,
    communityLabel: "Haus",
    recipientLabel: "Verwaltung",
    asOf: "2026-12-01",
    sections: [{ id: SECTION, label: "Nächster Schritt", text: "Termin erfragen." }],
    attachments: [
      {
        path: ORIGINAL,
        name: "Geprüfter Beleg.pdf",
        proof: createHash("sha256").update(BYTES).digest("hex"),
      },
      { path: OTHER, name: "Andere.pdf", proof: "unselected" },
    ],
  };
  options.read.mockImplementation(() => Effect.sync(() => ({ ...scope })));
  return {
    notes,
    files,
    scope,
    layer: appServicesLayer(adapters, { language: "de", developmentMode: false }),
  };
};

const confirmOutput = Effect.gen(function* () {
  const preview = yield* previewOutput(request);
  const saved = yield* saveReviewedOutput(preview, true);
  return { preview, saved };
});

describe("the reviewed handoff package (PBI-29)", () => {
  it.effect("lists the empty attachment selection under the configured workspace", () => {
    const f = fixture("Beirat/Arbeit");
    return Effect.gen(function* () {
      yield* ready;
      const preview = yield* previewOutput({ ...request, attachmentPaths: [] });
      yield* saveReviewedOutput(preview, true);
      const handoff = yield* exportHandoff(preview.id);
      assert.strictEqual(handoff.path, "Beirat/Arbeit/Ausgabepakete/Sachstand 2026-12-01.zip");
      const bytes = f.files.bytes(handoff.path);
      assert.isDefined(bytes);
      const archive = unzipSync(bytes);
      assert.sameMembers(Object.keys(archive), ["Sachstand.md", "Anlagen.md"]);
      assert.include(new TextDecoder().decode(archive["Anlagen.md"]), "Keine Anlagen ausgewählt.");
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("blocks the retained output after private original removal", () => {
    const f = fixture();
    return Effect.gen(function* () {
      const { preview, saved } = yield* confirmOutput;
      yield* NoteStore.use((store) =>
        store.update(saved.path, () =>
          Result.succeed({
            set: { removed_attachment_count: 1 },
            remove: ["attachment_paths"],
          }),
        ),
      );
      assert.deepInclude(yield* Effect.flip(exportHandoff(preview.id)), {
        _tag: "InvalidOutputError",
        reason: "attachment",
      });
      assert.sameMembers(f.files.paths(), [ORIGINAL, OTHER]);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("requires a fresh review when the former recipient is out of scope", () => {
    const f = fixture();
    return Effect.gen(function* () {
      const { preview } = yield* confirmOutput;
      options.read.mockImplementationOnce(() =>
        Effect.fail(new InvalidOutputError({ reason: "scope" })),
      );
      assert.deepInclude(yield* Effect.flip(exportHandoff(preview.id)), {
        _tag: "InvalidOutputError",
        reason: "stale",
      });
      assert.sameMembers(f.files.paths(), [ORIGINAL, OTHER]);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("exports the original reviewed day, exact text and only selected bytes", () => {
    const f = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const { preview } = yield* confirmOutput;
      f.scope.asOf = "2026-12-02";
      const handoff = yield* exportHandoff(preview.id);
      assert.strictEqual(handoff.path, "WEG Manager/Ausgabepakete/Sachstand 2026-12-01.zip");
      assert.strictEqual(handoff.url, `memory://${handoff.path}`);
      const bytes = f.files.bytes(handoff.path);
      assert.isDefined(bytes);
      const archive = unzipSync(bytes);
      assert.sameMembers(Object.keys(archive), [
        "Sachstand.md",
        "Anlagen.md",
        "Anlagen/001-Geprufter-Beleg.pdf",
      ]);
      const decoder = new TextDecoder();
      assert.strictEqual(decoder.decode(archive["Sachstand.md"]), preview.text);
      assert.include(decoder.decode(archive["Anlagen.md"]), "Anlagen/001-Geprufter-Beleg.pdf");
      assert.deepEqual(archive["Anlagen/001-Geprufter-Beleg.pdf"], BYTES);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("lists saved outputs only for the chosen anchor and community", () => {
    const f = fixture();
    return Effect.gen(function* () {
      yield* ready;
      const { preview, saved } = yield* confirmOutput;
      const expected = [
        {
          id: preview.id,
          title: preview.title,
          asOf: "2026-12-01",
          audience: "manager",
          recipientLabel: "Verwaltung",
        },
      ];
      assert.deepEqual(yield* readHandoffChoices(ANCHOR), expected);
      f.notes.seed("Other.md", {
        ...saved.frontmatter,
        id: "output-22222222-2222-4222-8222-222222222222",
        anchor_matter_id: matterId(2),
      });
      yield* rebuildNoteIndex;
      const choices = yield* readHandoffChoices(ANCHOR);
      assert.deepEqual(choices, expected);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect(
    "rejects bytes differing from the verified original even when the proof lookup was current",
    () => {
      const f = fixture();
      return Effect.gen(function* () {
        const { preview } = yield* confirmOutput;
        f.files.seed(ORIGINAL, Uint8Array.of(13));
        const failure = yield* Effect.flip(exportHandoff(preview.id));
        assert.deepInclude(failure, { _tag: "InvalidOutputError", reason: "attachment" });
        assert.sameMembers(f.files.paths(), [ORIGINAL, OTHER]);
      }).pipe(Effect.provide(f.layer));
    },
  );

  it.effect("requires a fresh review when a selected attachment is no longer available", () => {
    const f = fixture();
    return Effect.gen(function* () {
      const { preview } = yield* confirmOutput;
      f.files.remove(ORIGINAL);
      f.scope.attachments.shift();
      assert.deepInclude(yield* Effect.flip(exportHandoff(preview.id)), {
        _tag: "InvalidOutputError",
        reason: "attachment",
      });
      assert.deepEqual(f.files.paths(), [OTHER]);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("refuses an edited saved body without publishing a package", () => {
    const f = fixture();
    return Effect.gen(function* () {
      const { preview, saved } = yield* confirmOutput;
      yield* NoteStore.use((store) =>
        store.update(
          saved.path,
          () => Result.succeed({}),
          () => "Other text",
        ),
      );
      const failure = yield* Effect.flip(exportHandoff(preview.id));
      assert.deepInclude(failure, { _tag: "InvalidOutputError", reason: "stale" });
      assert.sameMembers(f.files.paths(), [ORIGINAL, OTHER]);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect("checks the saved note after assembling the archive and before writing it", () => {
    const f = fixture();
    return Effect.gen(function* () {
      const { preview, saved } = yield* confirmOutput;
      options.read
        .mockImplementationOnce(() => Effect.succeed(f.scope))
        .mockImplementationOnce(() =>
          NoteStore.use((store) =>
            store.update(
              saved.path,
              () => Result.succeed({}),
              () => "Late edit",
            ),
          ).pipe(Effect.orDie, Effect.as(f.scope)),
        );
      const failure = yield* Effect.flip(exportHandoff(preview.id));
      assert.deepInclude(failure, { _tag: "InvalidOutputError", reason: "stale" });
      assert.sameMembers(f.files.paths(), [ORIGINAL, OTHER]);
    }).pipe(Effect.provide(f.layer));
  });
});

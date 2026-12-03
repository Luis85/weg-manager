import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Result } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  connectGoogle,
  executeGoogle,
  GoogleHost,
  googleDriveChoices,
  previewDrive,
  previewGmail,
  type GmailTransfer,
} from "../../../../src/application/google";
import { rebuildNoteIndex } from "../../../../src/application/notes";
import {
  createOwnerInformation,
  ownerInformationList,
  previewOutput,
  previewOwnerDispatch,
  readOwnerInformation,
  reviewOwnerInformation,
  saveReviewedOutput,
} from "../../../../src/application/outbox";
import { testAdapters } from "../../../support/adapters";
import { originalClassificationHistory } from "../../../support/matters/classification";
import {
  AW,
  FOLDER,
  communityNote,
  matterId,
  matterNote,
  ready,
} from "../../../support/matters/fixture";

const original = "WEG Manager/Quellen/Geprüfter Beleg.pdf";
const withheld = "WEG Manager/Quellen/Privater Beleg.pdf";
const unselected = "WEG Manager/Quellen/Anderer Sachbeleg.pdf";
const bytes = Uint8Array.of(12, 21, 42);
const matter = matterId(1);
const recipient = "owner@example.test";
const gmail = {
  to: recipient,
  cc: "",
  bcc: "",
  subject: "Geprüfte Angaben",
  languages: ["de", "en"] as const,
};

const sourceNote = (n: number) => ({
  schema: "weg-manager.source/v1",
  id: `source-00000000-0000-4000-8000-00000000000${n}`,
  subject: "Quelle",
  community_id: AW,
  matter_ids: [matter],
  kind: "mail",
  origin: "Mail",
});

const setup = (evidence = bytes) => {
  const { adapters, notes, files } = testAdapters();
  const sent: GmailTransfer[] = [];
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101));
  notes.seed(FOLDER + "/Vorgang.md", matterNote(1));
  for (const [index, path] of [original, withheld, unselected].entries()) {
    const row = sourceNote(index + 1);
    notes.seed(`WEG Manager/Quellen/Beleg ${index}.md`, {
      ...row,
      files: [`[[${path}]]`],
      classification_history: originalClassificationHistory(
        row,
        path,
        evidence,
        path === withheld ? "private" : "information",
      ),
    });
    files.seed(path, evidence);
  }
  const uploads: string[][] = [];
  const googleHost = Layer.succeed(GoogleHost, {
    available: Effect.succeed(true),
    authorize: (services) =>
      Effect.succeed({
        subject: "test-subject",
        email: "pilot@example.test",
        services,
        accessToken: "fixture-token",
        expiresAt: Number.MAX_SAFE_INTEGER,
      }),
    revoke: () => Effect.void,
    send: (_token, input) =>
      Effect.sync(() => {
        sent.push(input);
        return { status: "confirmed", value: { id: "fixture-reference" } };
      }),
    share: (_token, input) =>
      Effect.sync(() => {
        uploads.push(input.files.map(({ name }) => name));
        return input.files.map(({ name }) => ({
          name,
          upload: { status: "not-attempted" },
          permissions: [],
          accessVerified: false,
        }));
      }),
  });
  return {
    layer: appServicesLayer(
      { ...adapters, googleHost },
      { language: "de", developmentMode: false },
    ),
    files,
    sent,
    uploads,
  };
};

const draft = Effect.gen(function* () {
  yield* ready;
  yield* createOwnerInformation({
    title: "Teststand",
    community_id: AW,
    matter_ids: [matter],
    facts: "Geprüfte Information",
    deadlines: "",
    actions: "",
    text_de: "Freigegebener Text",
    text_en: "Approved text",
    attachment_paths: [original, withheld],
  });
  yield* rebuildNoteIndex;
  const record = (yield* ownerInformationList).records[0];
  assert.isDefined(record);
  const review = yield* readOwnerInformation(record);
  const first = yield* reviewOwnerInformation(record, "de", review);
  return yield* previewOwnerDispatch(record, yield* reviewOwnerInformation(record, "en", first));
});

describe("Google pilot export evidence", () => {
  it.effect("sends the exact approved language versions and chosen disclosed bytes only", () => {
    const f = setup();
    return Effect.gen(function* () {
      const source = yield* draft;
      assert.deepInclude(yield* Effect.flip(connectGoogle([])), { reason: "permissions" });
      yield* connectGoogle(["drive"]);
      assert.deepInclude(
        yield* Effect.flip(previewGmail(source, { ...gmail, attachments: [original] })),
        {
          reason: "permissions",
        },
      );
      yield* connectGoogle(["gmail"]);
      for (const attachments of [[original, original], [withheld], [unselected]]) {
        const failure = yield* Effect.flip(previewGmail(source, { ...gmail, attachments }));
        assert.deepInclude(failure, { reason: "attachment" });
      }
      assert.isTrue(
        Result.isFailure(
          yield* Effect.result(
            previewGmail(source, {
              ...gmail,
              cc: recipient.toUpperCase(),
              attachments: [original],
            }),
          ),
        ),
      );
      assert.isTrue(
        Result.isFailure(
          yield* Effect.result(
            previewGmail(source, { ...gmail, languages: ["en", "en"], attachments: [original] }),
          ),
        ),
      );
      const preview = yield* previewGmail(source, { ...gmail, attachments: [original] });
      assert.deepEqual(preview.files, [{ path: original, name: "Geprüfter Beleg.pdf" }]);
      assert.equal(preview.text, "Freigegebener Text\n\n---\n\nApproved text");
      yield* executeGoogle(preview);
      assert.lengthOf(f.sent, 1);
      assert.deepEqual(f.sent[0]?.attachments, [{ name: "Geprüfter Beleg.pdf", bytes }]);
    }).pipe(Effect.provide(f.layer));
  });

  it.effect(
    "rejects a reviewed attachment above the pilot byte limit before contacting Gmail",
    () => {
      const f = setup(new Uint8Array(5_000_001));
      return Effect.gen(function* () {
        const source = yield* draft;
        yield* connectGoogle(["gmail"]);
        const error = yield* Effect.flip(
          previewGmail(source, { ...gmail, attachments: [original] }),
        );
        assert.deepInclude(error, { reason: "attachment" });
        assert.isEmpty(f.sent);
      }).pipe(Effect.provide(f.layer));
    },
  );

  it.effect(
    "offers only saved output files and protects the reviewed bytes before Drive upload",
    () => {
      const f = setup();
      return Effect.gen(function* () {
        yield* ready;
        const output = yield* previewOutput({
          anchorId: matter,
          audience: { kind: "owners" },
          matterIds: [matter],
          sectionIds: [matter + "/status"],
          attachmentPaths: [original],
        });
        yield* saveReviewedOutput(output, true);
        yield* connectGoogle(["drive"]);
        const choices = yield* googleDriveChoices(output.id);
        assert.deepEqual(choices.attachments, [{ path: original, name: "Geprüfter Beleg.pdf" }]);
        const request = { recipients: recipient, document: false, attachments: [] };
        assert.deepInclude(yield* Effect.flip(previewDrive(output.id, request)), {
          reason: "fields",
        });
        assert.isTrue(
          Result.isFailure(
            yield* Effect.result(
              previewDrive(output.id, { ...request, attachments: [unselected] }),
            ),
          ),
        );
        const preview = yield* previewDrive(output.id, { ...request, attachments: [original] });
        assert.equal(preview.text, "");
        f.files.seed(original, Uint8Array.of(42, 21, 12));
        assert.isTrue(Result.isFailure(yield* Effect.result(executeGoogle(preview))));
        assert.isEmpty(f.uploads);
      }).pipe(Effect.provide(f.layer));
    },
  );
});

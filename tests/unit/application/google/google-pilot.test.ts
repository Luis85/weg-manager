import { assert, describe, it } from "@effect/vitest";
import { Clock, Effect, Layer, Result } from "effect";
import { TestClock } from "effect/testing";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  connectGoogle,
  copyGoogleLink,
  disconnectGoogle,
  executeGoogle,
  GoogleHost,
  googleAttempts,
  googleConnection,
  previewDrive,
  previewGmail,
  resolveGoogleAttempt,
  type DriveTransferResult,
} from "../../../../src/application/google";
import {
  createOwnerInformation,
  ownerInformationList,
  previewOutput,
  previewOwnerDispatch,
  readOwnerInformation,
  reviewOwnerInformation,
  saveReviewedOutput,
} from "../../../../src/application/outbox";
import { validGoogleRecipients, validGoogleSubject } from "../../../../src/domain/google";
import { NoteStore, rebuildNoteIndex, VaultFiles } from "../../../../src/application/notes";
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

const mail = {
  to: "first@example.test",
  cc: "",
  bcc: "second@example.test",
  subject: "Geprüfte Nachricht",
  languages: ["en" as const],
  attachments: [],
};
const contactPath = "WEG Manager/Kontakte/Verwaltung.md";
const contactAddress = "manager@example.test";
const driveLink = "https://drive.google.com/file/d/pilot-file/view";
const driveInput = { recipients: contactAddress, document: true, attachments: [] };
const hiddenAttemptId = "google-attempt-00000000-0000-4000-8000-000000000001";
const hiddenAttemptPath = "WEG Manager/Google-Übertragungen/" + hiddenAttemptId + ".md";

const local = ({ changeDuringReservation = false, hideJournal = false } = {}) => {
  const { adapters, clipboard, notes } = testAdapters();
  notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(101));
  notes.seed(
    contactPath,
    contactNote(201, AW, {
      email: contactAddress,
      roles: [`${AW}:manager`],
    }),
  );
  notes.seed(FOLDER + "/Vorgang.md", matterNote(5));
  let sent = 0;
  let uploaded = 0;
  const revoked: string[] = [];
  let account = "pilot@example.test";
  let unknown = true;
  let expiresAt = Number.MAX_SAFE_INTEGER;
  const requests: string[] = [];
  const driveRequests: string[] = [];
  const googleHost = Layer.succeed(GoogleHost, {
    available: Effect.succeed(true),
    authorize: (services) =>
      Effect.succeed({
        subject: account,
        email: account,
        services,
        accessToken: "fake bearer never persisted",
        expiresAt,
      }),
    revoke: (token) =>
      Effect.sync(() => {
        revoked.push(token);
      }),
    send: (_token, input) =>
      Effect.sync(() => {
        sent += 1;
        requests.push(input.text);
        return unknown
          ? { status: "unknown", reason: "uncertain" }
          : { status: "confirmed", value: { id: "email-reference" } };
      }),
    share: (_token, { files, recipients }) =>
      Effect.sync(() => {
        uploaded += 1;
        driveRequests.push(...files.map(({ bytes }) => new TextDecoder().decode(bytes)));
        return files.map(({ name }): DriveTransferResult => ({
          name,
          target: { status: "confirmed", value: { id: "pilot-folder" } },
          upload: { status: "confirmed", value: { id: "pilot-file" } },
          permissions: recipients.map((recipient) => ({
            recipient,
            result: unknown
              ? { status: "unknown", reason: "uncertain" }
              : { status: "confirmed", value: { id: "reader" } },
          })),
          accessVerified: !unknown,
          ...(unknown ? {} : { link: driveLink }),
        }));
      }),
  });
  const liveNoteStore = !changeDuringReservation
    ? adapters.noteStore
    : Layer.effect(
        NoteStore,
        Effect.map(NoteStore, (base) =>
          NoteStore.of({
            ...base,
            create: (record) =>
              base.create(record).pipe(
                Effect.tap(() =>
                  Effect.sync(() => {
                    if (record.frontmatter["schema"] === "weg-manager.google-attempt/v1") {
                      notes.seed(
                        contactPath,
                        contactNote(201, AW, {
                          email: "changed@example.test",
                          roles: [`${AW}:manager`],
                        }),
                      );
                    }
                  }),
                ),
              ),
          }),
        ),
      ).pipe(Layer.provide(adapters.noteStore));
  const noteStore = !hideJournal
    ? liveNoteStore
    : Layer.effect(
        NoteStore,
        Effect.map(NoteStore, (base) => ({
          ...base,
          list: Effect.map(base.list, (entries) =>
            entries.filter(({ path }) => path !== hiddenAttemptPath),
          ),
        })),
      ).pipe(Layer.provide(liveNoteStore));
  const vaultFiles = !hideJournal
    ? adapters.vaultFiles
    : Layer.effect(
        VaultFiles,
        Effect.map(VaultFiles, (base) => ({
          ...base,
          listPaths: Effect.map(base.listPaths, (paths) => [...paths, hiddenAttemptPath]),
        })),
      ).pipe(Layer.provide(adapters.vaultFiles));
  return {
    layer: appServicesLayer(
      { ...adapters, googleHost, noteStore, vaultFiles },
      { language: "de", developmentMode: false },
    ),
    sent: () => sent,
    requests,
    uploaded: () => uploaded,
    revoked,
    driveRequests,
    clipboard,
    setAccount: (email: string) => {
      account = email;
    },
    expireOn: (instant: number) => {
      expiresAt = instant;
    },
    succeed: () => {
      unknown = false;
    },
    notes,
  };
};

const preparedOwner = Effect.gen(function* () {
  yield* ready;
  yield* createOwnerInformation({
    title: "Teststand",
    community_id: AW,
    matter_ids: [matterId(5)],
    facts: "Geprüfter Beleg",
    deadlines: "",
    actions: "",
    text_de: "Freigegebener Text",
    text_en: "Approved text",
    attachment_paths: [],
  });
  yield* rebuildNoteIndex;
  const record = (yield* ownerInformationList).records[0];
  assert.isDefined(record);
  const preview = yield* readOwnerInformation(record);
  const first = yield* reviewOwnerInformation(record, "de", preview);
  const both = yield* reviewOwnerInformation(record, "en", first);
  return yield* previewOwnerDispatch(record, both);
});

const preparedOutput = Effect.gen(function* () {
  yield* ready;
  const id = matterId(5);
  const approved = yield* previewOutput({
    anchorId: id,
    audience: { kind: "manager", contactId: MANAGER },
    matterIds: [id],
    sectionIds: [id + "/status"],
    attachmentPaths: [],
  });
  yield* saveReviewedOutput(approved, true);
  return approved;
});

describe("Google desktop pilot", () => {
  it("accepts named addresses and rejects header injection and duplicate bare addresses", () => {
    assert.isTrue(validGoogleRecipients("first@example.test, second@example.test", true));
    assert.isFalse(validGoogleRecipients("first@example.test\nBcc: other@example.test", true));
    assert.isFalse(validGoogleRecipients("first@example.test, FIRST@EXAMPLE.TEST", true));
    assert.isFalse(validGoogleRecipients("", true));
    assert.isTrue(validGoogleRecipients("", false));
    assert.isFalse(validGoogleSubject("Text\nCc: first@example.test"));
  });

  it.effect(
    "reserves locally, never retries an uncertain send and requires an explicit new preview",
    () => {
      const state = local();
      return Effect.gen(function* () {
        const source = yield* preparedOwner;
        yield* connectGoogle(["gmail"]);
        const preview = yield* previewGmail(source, mail);
        assert.deepEqual(preview.recipients, ["first@example.test"]);
        assert.equal(preview.text, "Approved text");
        assert.equal(state.sent(), 0);
        const unknown = yield* executeGoogle(preview);
        assert.equal(unknown.status, "unknown");
        assert.equal((yield* executeGoogle(preview)).status, "unknown");
        assert.isTrue(Result.isFailure(yield* Effect.result(previewGmail(source, mail))));
        assert.equal(state.sent(), 1);
        const recorded = yield* googleAttempts;
        assert.equal(recorded[0]?.messageId, preview.messageId);
        const store = yield* NoteStore;
        const attempts = (yield* store.list).filter(
          ({ frontmatter }) => frontmatter["id"] === unknown.id,
        );
        assert.lengthOf(attempts, 1);
        const stored = attempts[0];
        assert.isDefined(stored);
        const file = yield* store.readBody(stored.path);
        assert.include(file, "Approved text");
        assert.notInclude(file, "fake bearer never persisted");
        assert.equal(
          (yield* resolveGoogleAttempt(unknown, "not-sent")).status,
          "manually-not-sent",
        );
        state.succeed();
        const fresh = yield* previewGmail(source, mail);
        assert.notEqual(fresh.messageId, preview.messageId);
        const sent = yield* executeGoogle(fresh);
        assert.equal(sent.reference, "email-reference");
        assert.equal(sent.status, "confirmed");
        assert.deepEqual(state.requests, ["Approved text", "Approved text"]);
      }).pipe(Effect.provide(state.layer));
    },
  );

  it.effect(
    "shares only a reviewed Drive file, records partial access and copies only a verified link",
    () => {
      const state = local();
      return Effect.gen(function* () {
        const output = yield* preparedOutput;
        yield* connectGoogle(["drive"]);
        assert.isTrue(
          Result.isFailure(
            yield* Effect.result(
              previewDrive(output.id, { ...driveInput, recipients: "other@example.test" }),
            ),
          ),
        );
        const preview = yield* previewDrive(output.id, driveInput);
        assert.equal(state.uploaded(), 0);
        const first = yield* executeGoogle(preview);
        assert.equal(first.status, "partial");
        assert.equal(first.files[0]?.target?.reference, "pilot-folder");
        assert.equal(first.files[0]?.upload, "confirmed");
        assert.equal(first.files[0]?.permissions[0]?.status, "unknown");
        assert.isTrue(Result.isFailure(yield* Effect.result(copyGoogleLink(first, driveLink))));
        assert.isTrue(Result.isFailure(yield* Effect.result(previewDrive(output.id, driveInput))));
        yield* resolveGoogleAttempt(first, "sent");
        state.succeed();
        const next = yield* previewDrive(output.id, driveInput);
        const shared = yield* executeGoogle(next);
        assert.equal(shared.status, "confirmed");
        assert.deepEqual(state.driveRequests, [output.text, output.text]);
        assert.deepEqual(state.clipboard.writes(), []);
        yield* copyGoogleLink(shared, driveLink);
        assert.deepEqual(state.clipboard.writes(), [driveLink]);
      }).pipe(Effect.provide(state.layer));
    },
  );

  it.effect("rejects a stale Drive preview when the reviewed contact email changes", () => {
    const state = local();
    return Effect.gen(function* () {
      const output = yield* preparedOutput;
      yield* connectGoogle(["drive"]);
      const preview = yield* previewDrive(output.id, driveInput);
      yield* NoteStore.use((store) =>
        store.update(contactPath, () =>
          Result.succeed({
            set: { email: "changed@example.test" },
          }),
        ),
      );
      assert.isTrue(Result.isFailure(yield* Effect.result(executeGoogle(preview))));
      assert.equal(state.uploaded(), 0);
    }).pipe(Effect.provide(state.layer));
  });

  it.effect("checks addresses again after reserving a durable attempt", () => {
    const state = local({ changeDuringReservation: true });
    return Effect.gen(function* () {
      const output = yield* preparedOutput;
      yield* connectGoogle(["drive"]);
      const preview = yield* previewDrive(output.id, driveInput);
      assert.isTrue(Result.isFailure(yield* Effect.result(executeGoogle(preview))));
      assert.equal(state.uploaded(), 0);
      assert.equal((yield* googleAttempts)[0]?.status, "failed");
    }).pipe(Effect.provide(state.layer));
  });

  it.effect("blocks another send when a pending attempt exists before Obsidian indexes it", () => {
    const state = local({ hideJournal: true });
    return Effect.gen(function* () {
      const source = yield* preparedOwner;
      state.notes.seed(
        hiddenAttemptPath,
        {
          schema: "weg-manager.google-attempt/v1",
          id: hiddenAttemptId,
          service: "gmail",
          status: "pending",
          community_id: AW,
          source_id: source.origin.id,
          title: "Geprüfte Nachricht",
          account: "pilot@example.test",
          account_subject: "pilot@example.test",
          recipients: ["first@example.test"],
          attempted_at: "2026-12-03T10:00:00.000Z",
        },
        JSON.stringify({ text: "Approved text", cc: [], bcc: [], reviewedFiles: [], files: [] }),
      );
      yield* connectGoogle(["gmail"]);
      assert.isTrue(Result.isFailure(yield* Effect.result(previewGmail(source, mail))));
      assert.equal((yield* googleAttempts)[0]?.status, "unknown");
      assert.equal(state.sent(), 0);
    }).pipe(Effect.provide(state.layer));
  });

  it.effect("invalidates reviewed actions when disconnecting and replacing the account", () => {
    const state = local();
    return Effect.gen(function* () {
      const source = yield* preparedOwner;
      const connected = yield* connectGoogle(["gmail"]);
      assert.equal(connected.account?.email, "pilot@example.test");
      const preview = yield* previewGmail(source, mail);
      yield* disconnectGoogle;
      assert.isUndefined((yield* googleConnection).account);
      state.setAccount("another@example.test");
      yield* connectGoogle(["gmail"]);
      assert.isTrue(Result.isFailure(yield* Effect.result(executeGoogle(preview))));
      assert.equal(state.sent(), 0);
    }).pipe(Effect.provide(state.layer));
  });

  it.effect("removes an expired account from the active session before a reviewed write", () => {
    const state = local();
    return Effect.gen(function* () {
      const source = yield* preparedOwner;
      state.expireOn((yield* Clock.currentTimeMillis) + 60_000);
      yield* connectGoogle(["gmail"]);
      const preview = yield* previewGmail(source, mail);
      yield* TestClock.adjust(61_000);
      assert.deepInclude(yield* Effect.flip(executeGoogle(preview)), { reason: "permissions" });
      assert.isUndefined((yield* googleConnection).account);
      assert.equal(state.sent(), 0);
    }).pipe(Effect.provide(state.layer));
  });

  it.effect("keeps an unclear Gmail attempt tied to the account that sent it", () => {
    const state = local();
    return Effect.gen(function* () {
      const source = yield* preparedOwner;
      yield* connectGoogle(["gmail"]);
      const attempt = yield* executeGoogle(yield* previewGmail(source, mail));
      state.setAccount("another@example.test");
      yield* connectGoogle(["gmail"]);
      assert.lengthOf(state.revoked, 1);
      assert.deepInclude(yield* Effect.flip(resolveGoogleAttempt(attempt, "sent")), {
        reason: "review",
      });
      state.setAccount("pilot@example.test");
      yield* connectGoogle(["gmail"]);
      assert.equal((yield* resolveGoogleAttempt(attempt, "sent")).status, "manually-sent");
      assert.equal(state.sent(), 1);
    }).pipe(Effect.provide(state.layer));
  });
});

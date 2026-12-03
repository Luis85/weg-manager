import { Effect, Equal } from "effect";
import { recordId } from "../../domain/notes";
import { withOriginalRetentionPermit } from "../matters";
import { IdGenerator } from "../notes";
import type { DispatchPreview } from "../outbox";
import { Clipboard } from "../shell";
import { readGoogleBasis, type GoogleBasis } from "./basis";
import { googleError } from "./errors";
import {
  assertResolved,
  attempts,
  driveOutcome,
  gmailOutcome,
  recordOutcome,
  reserveAttempt,
  unresolvedAttempt,
  type GoogleAttempt,
} from "./journal";
import type {
  GoogleCredentials,
  GoogleDriveInput,
  GoogleGmailInput,
  GoogleHost,
  GooglePreview,
  PreparedSource,
} from "./ports";
import { forGoogleService, inGoogleState } from "./session";

const proof = (
  { sourceId, communityId, details, files }: GoogleBasis,
  { subject }: GoogleCredentials,
) =>
  JSON.stringify([
    subject,
    sourceId,
    communityId,
    details,
    files.map(({ path, name, digest }) => [path, name, digest]),
  ]);

const prepare = (source: PreparedSource) =>
  inGoogleState((state) =>
    Effect.gen(function* () {
      const account = yield* forGoogleService(state, source.service);
      const current = yield* readGoogleBasis(source);
      yield* assertResolved(yield* attempts(state.pending), current, source.service);
      const uuid = yield* IdGenerator.use((generator) => generator.uuid);
      const id = recordId("google-attempt", uuid);
      const preview: GooglePreview = {
        ...current.details,
        id,
        service: source.service,
        account: account.email,
        files: current.files.map(({ path, name }) => ({ path, name })),
        ...(source.service === "gmail" ? { messageId: `<${uuid}@weg-manager.invalid>` } : {}),
      };
      const earliest = state.previews.keys().next().value;
      if (state.previews.size >= 16 && earliest !== undefined) state.previews.delete(earliest);
      state.previews.set(id, { preview, source, basis: proof(current, account) });
      return structuredClone(preview);
    }).pipe(withOriginalRetentionPermit),
  );

export const previewGmail = (dispatch: DispatchPreview, input: GoogleGmailInput) =>
  prepare({
    service: "gmail",
    dispatch,
    input: { ...input, languages: [...input.languages], attachments: [...input.attachments] },
  });
export const previewDrive = (outputId: string, input: GoogleDriveInput) =>
  prepare({ service: "drive", outputId, input: { ...input, attachments: [...input.attachments] } });

const transmit = (
  host: GoogleHost["Service"],
  { accessToken, email }: GoogleCredentials,
  preview: GooglePreview,
  basis: GoogleBasis,
) => {
  const files = basis.files.map(({ name, bytes }) => ({ name, bytes }));
  if (preview.service === "drive") {
    return Effect.map(
      host.share(accessToken, { owner: email, recipients: preview.recipients, files }),
      driveOutcome,
    );
  }
  return Effect.map(
    host.send(accessToken, {
      from: email,
      to: preview.recipients,
      cc: preview.cc,
      bcc: preview.bcc,
      subject: preview.title,
      text: preview.text,
      attachments: files,
      messageId: preview.messageId ?? "",
    }),
    gmailOutcome,
  );
};

/** Once reserved, the attempt records the bounded request's outcome even if the view closes. */
export const executeGoogle = (shown: GooglePreview) =>
  inGoogleState((state) =>
    Effect.gen(function* () {
      const entries = yield* attempts(state.pending);
      const previous = entries.find(({ summary }) => summary.id === shown.id);
      if (previous !== undefined) return previous.summary;
      const saved = state.previews.get(shown.id);
      if (saved === undefined || !Equal.equals(saved.preview, shown)) {
        return yield* Effect.fail(googleError("review"));
      }
      const account = yield* forGoogleService(state, saved.source.service);
      const current = yield* readGoogleBasis(saved.source);
      if (proof(current, account) !== saved.basis) return yield* Effect.fail(googleError("review"));
      yield* assertResolved(entries, current, saved.source.service);
      return yield* Effect.uninterruptible(
        Effect.gen(function* () {
          const reserved = yield* reserveAttempt(state.pending, saved.preview, current, account);
          state.previews.delete(shown.id);
          const checked = yield* Effect.result(readGoogleBasis(saved.source));
          if (checked._tag === "Failure" || proof(checked.success, account) !== saved.basis) {
            yield* recordOutcome(state.pending, reserved, { status: "failed", files: [] });
            return yield* Effect.fail(googleError("review"));
          }
          const outcome = yield* transmit(state.host, account, saved.preview, checked.success);
          return yield* recordOutcome(state.pending, reserved, outcome);
        }),
      );
    }).pipe(withOriginalRetentionPermit),
  );

export const googleAttempts = inGoogleState((state) =>
  Effect.map(attempts(state.pending), (entries) =>
    entries
      .map(({ summary }) => summary)
      .toSorted((left, right) => right.stamp.localeCompare(left.stamp)),
  ),
);

const unchangedAttempt = (pending: Parameters<typeof attempts>[0], shown: GoogleAttempt) =>
  Effect.gen(function* () {
    const current = (yield* attempts(pending)).find(({ summary }) => summary.id === shown.id);
    if (current === undefined || !Equal.equals(shown, current.summary)) {
      return yield* Effect.fail(googleError("journal"));
    }
    return current;
  });

export const resolveGoogleAttempt = (shown: GoogleAttempt, resolution: "sent" | "not-sent") =>
  inGoogleState((state) =>
    Effect.gen(function* () {
      const current = yield* unchangedAttempt(state.pending, shown);
      if (!unresolvedAttempt(shown)) {
        return yield* Effect.fail(googleError("journal"));
      }
      const account = yield* forGoogleService(state, current.values.service);
      if (account.subject !== current.values.account_subject)
        return yield* Effect.fail(googleError("review"));
      return yield* recordOutcome(state.pending, current, {
        status: resolution === "sent" ? "manually-sent" : "manually-not-sent",
        files: current.content.files,
      });
    }),
  );

export const copyGoogleLink = (shown: GoogleAttempt, link: string) =>
  inGoogleState((state) =>
    Effect.gen(function* () {
      const current = yield* unchangedAttempt(state.pending, shown);
      if (!current.content.files.some((file) => file.link === link))
        return yield* Effect.fail(googleError("journal"));
      return yield* Clipboard.use((clipboard) => clipboard.write(link));
    }),
  );

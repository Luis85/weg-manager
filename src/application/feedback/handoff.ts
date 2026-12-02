import { Effect } from "effect";
import { validFeedbackDraft } from "../../domain/feedback";
import { NoteWriteRefusedError, readCurrentNote, sha256 } from "../notes";
import { Clipboard } from "../shell";
import { InvalidFeedbackHandoffError } from "./errors";
import { editableFeedback, indexedFeedbackPath, type ProductFeedback } from "./records";

export type ProductFeedbackPreview = {
  readonly id: string;
  readonly text: string;
  readonly fingerprint: string;
};

const clipboardFingerprint = (id: string, text: string) =>
  sha256(new TextEncoder().encode(JSON.stringify([id, text])));

const requireEditableFeedback = (id: string) =>
  Effect.gen(function* () {
    const path = yield* indexedFeedbackPath(id);
    const note = yield* readCurrentNote(path);
    yield* Effect.fromResult(editableFeedback(note, id));
  });

export const previewProductFeedback = (record: ProductFeedback, text: string) =>
  Effect.gen(function* () {
    if (!validFeedbackDraft(text)) {
      return yield* Effect.fail(new InvalidFeedbackHandoffError({ reason: "draft" }));
    }
    if (!record.editable || record.id === undefined) {
      return yield* Effect.fail(new NoteWriteRefusedError({ reason: "identity" }));
    }
    const id = record.id;
    yield* requireEditableFeedback(id);
    const fingerprint = yield* clipboardFingerprint(id, text);
    return { id, text, fingerprint } satisfies ProductFeedbackPreview;
  });

export const copyProductFeedback = (
  preview: ProductFeedbackPreview,
  approvedFingerprint: string | undefined,
) =>
  Effect.gen(function* () {
    const { id, text, fingerprint } = preview;
    const current = yield* clipboardFingerprint(id, text);
    if (!validFeedbackDraft(text) || approvedFingerprint !== current || fingerprint !== current) {
      return yield* Effect.fail(new InvalidFeedbackHandoffError({ reason: "unreviewed" }));
    }
    yield* requireEditableFeedback(id);
    yield* Clipboard.use((clipboard) => clipboard.write(text));
  });

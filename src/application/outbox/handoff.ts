import { Effect } from "effect";
import { matterType } from "../../domain/matters";
import type { OutputAttachment } from "../../domain/outbox";
import { withOriginalRetentionPermit } from "../matters";
import { noteSnapshot, sha256, VaultFiles, zipArchive } from "../notes";
import { Messages, SettingsService } from "../shell";
import { requireLive } from "./live-records";
import { invalidOutput, type OutputPreview } from "./output-preview";
import { readOutputForHandoff, readOutputRows } from "./output-snapshots";

/** Choices belong to the anchor's current community even after moving a case. */
export const readHandoffChoices = (anchorMatterId: string) =>
  Effect.gen(function* () {
    const matters = yield* noteSnapshot(matterType);
    const anchor = yield* requireLive(matterType, matters, anchorMatterId).pipe(
      Effect.catchTag("InvalidMessageBundleError", () => Effect.fail(invalidOutput("scope"))),
    );
    const community = anchor.values.community_id;
    if (community === undefined) return yield* Effect.fail(invalidOutput("scope"));
    const outputs = yield* readOutputRows;
    return outputs
      .flatMap((record) => {
        if (record.kind !== "editable" || record.issues.length > 0) return [];
        const { anchor_matter_id, community_id, title, as_of, audience, recipient_label } =
          record.values;
        if (anchor_matter_id !== anchorMatterId || community_id !== community) return [];
        if (
          title === undefined ||
          as_of === undefined ||
          audience === undefined ||
          recipient_label === undefined
        )
          return [];
        return [{ id: record.id, title, asOf: as_of, audience, recipientLabel: recipient_label }];
      })
      .toSorted(
        (left, right) => right.asOf.localeCompare(left.asOf) || left.id.localeCompare(right.id),
      );
  });

const fileName = (name: string) => {
  const cleaned = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "");
  const ending = /\.[A-Za-z0-9]{1,10}$/.exec(cleaned)?.[0] ?? "";
  const stem = cleaned.slice(0, Math.min(80, cleaned.length - ending.length));
  return `${stem || "file"}${ending}`;
};

const selectedOriginal = (file: OutputAttachment, index: number) =>
  VaultFiles.use((vault) =>
    Effect.gen(function* () {
      const current = yield* vault.read(file.path);
      if (current === undefined) return yield* Effect.fail(invalidOutput("attachment"));
      // Package the exact same bytes that this verification hashed.
      const bytes = current.slice();
      if ((yield* sha256(bytes)) !== file.proof)
        return yield* Effect.fail(invalidOutput("attachment"));
      const number = String(index + 1).padStart(3, "0");
      return { path: `Anlagen/${number}-${fileName(file.name)}`, bytes };
    }),
  );

const utf8 = new TextEncoder();

const buildHandoff = (preview: OutputPreview) =>
  Effect.gen(function* () {
    const originals = yield* Effect.forEach(preview.attachments, selectedOriginal, {
      concurrency: 4,
    });
    const { output } = (yield* Messages).outbox;
    const context = output.handoff.context[preview.request.audience.kind];
    const names =
      originals.length === 0
        ? output.noSelectedAttachments
        : originals.map(({ path }) => path).join("\n");
    const index = `${context}\n\n${output.selectedAttachments}\n\n\`\`\`\n${names}\n\`\`\`\n`;
    return yield* zipArchive([
      { path: "Sachstand.md", bytes: utf8.encode(preview.text) },
      { path: "Anlagen.md", bytes: utf8.encode(index) },
      ...originals,
    ]);
  });

/** Export the approved selection as a local package using the shared removal permit. */
export const exportHandoff = (outputId: string) =>
  Effect.gen(function* () {
    const reviewed = yield* readOutputForHandoff(outputId);
    const archive = yield* buildHandoff(reviewed);
    const { rootFolder } = yield* (yield* SettingsService).current;
    const vault = yield* VaultFiles;
    const verified = yield* readOutputForHandoff(outputId);
    if (verified.basisHash !== reviewed.basisHash)
      return yield* Effect.fail(invalidOutput("stale"));
    const folder = rootFolder === "/" ? "Ausgabepakete" : `${rootFolder}/Ausgabepakete`;
    const path = yield* vault.write(folder, `Sachstand ${reviewed.asOf}.zip`, archive);
    const url = yield* vault.resourceUrl(path);
    return { path, ...(url === undefined ? {} : { url }) };
  }).pipe(withOriginalRetentionPermit);

import { Effect, Equal } from "effect";
import { parseRecordId, recordId } from "../../domain/notes";
import {
  formatOutput,
  outputType,
  validOutputRequest,
  type OutputRequest,
} from "../../domain/outbox";
import { IdGenerator, sha256 } from "../notes";
import { Messages } from "../shell";
import { InvalidOutputError } from "./errors";
import { readOutputOptions } from "./output-scope";

export const invalidOutput = (reason: InvalidOutputError["reason"]) =>
  new InvalidOutputError({ reason });

const stableRequest = (request: OutputRequest): OutputRequest => ({
  anchorId: request.anchorId,
  audience: { ...request.audience },
  matterIds: [...request.matterIds],
  sectionIds: [...request.sectionIds],
  attachmentPaths: [...request.attachmentPaths],
});

const chosen = <A>(
  available: readonly A[],
  selection: readonly string[],
  keyOf: (value: A) => string,
) => {
  const keys = new Map<string, A | undefined>();
  for (const value of available) {
    const key = keyOf(value);
    keys.set(key, keys.has(key) ? undefined : value);
  }
  return selection.flatMap((id) => {
    const value = keys.get(id);
    return value === undefined ? [] : [value];
  });
};

const utf8 = new TextEncoder();

export const outputContent = (input: OutputRequest, reviewedDay?: string) =>
  Effect.gen(function* () {
    if (!validOutputRequest(input)) return yield* Effect.fail(invalidOutput("selection"));
    const request = stableRequest(input);
    const options = yield* readOutputOptions(request);
    const { communityId, communityLabel, recipientLabel } = options;
    const asOf = reviewedDay ?? options.asOf;
    const sections = chosen(options.sections, request.sectionIds, ({ id }) => id);
    const attachments = chosen(options.attachments, request.attachmentPaths, ({ path }) => path);
    if (sections.length !== request.sectionIds.length)
      return yield* Effect.fail(invalidOutput("selection"));
    if (attachments.length !== request.attachmentPaths.length)
      return yield* Effect.fail(
        invalidOutput(reviewedDay === undefined ? "selection" : "attachment"),
      );
    const { labels } = (yield* Messages).outbox.output;
    const text = formatOutput({ communityLabel, recipientLabel, asOf, sections }, labels);
    const title = `${labels.title} ${asOf}`;
    const content = {
      request,
      communityId,
      communityLabel,
      recipientLabel,
      asOf,
      sections,
      attachments,
      text,
      title,
    };
    const basisHash = yield* sha256(utf8.encode(JSON.stringify(content)));
    return { ...content, basisHash };
  });

export type OutputPreview = Effect.Success<ReturnType<typeof outputContent>> & {
  readonly id: string;
};

export const previewOutput = (request: OutputRequest) =>
  Effect.gen(function* () {
    const content = yield* outputContent(request);
    const uuid = yield* IdGenerator.use((generator) => generator.uuid);
    return { id: recordId(outputType.type, uuid), ...content } satisfies OutputPreview;
  });

export const assertOutputId = (id: string) =>
  parseRecordId(id)?.type === outputType.type
    ? Effect.void
    : Effect.fail(invalidOutput("selection"));

/** Approval belongs to these exact bytes, exclusions and recipient. */
export const assertCurrentOutput = (preview: OutputPreview) =>
  Effect.gen(function* () {
    const { id, ...shown } = preview;
    const current = yield* outputContent(shown.request).pipe(
      Effect.catchTag("InvalidOutputError", () => Effect.fail(invalidOutput("stale"))),
    );
    if (!Equal.equals(shown, current)) return yield* Effect.fail(invalidOutput("stale"));
    return { id, ...current };
  });

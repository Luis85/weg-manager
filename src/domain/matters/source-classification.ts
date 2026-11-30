import { Option, Schema } from "effect";
import { utcMoment } from "../notes";

export const SOURCE_CLASSIFICATIONS = ["information", "assessment", "private"] as const;
const Classification = Schema.Literals(SOURCE_CLASSIFICATIONS);
export type SourceClassification = typeof Classification.Type;

export type SourceClassificationTarget =
  { readonly kind: "text" } | { readonly kind: "original"; readonly path: string };

export type SourceClassificationInput = {
  readonly classification: string;
  readonly reason: string;
};

export const SourceClassificationIssue = Schema.Struct({
  key: Schema.Literals(["classification", "reason"]),
  code: Schema.Literals(["classification.invalid", "reason.required"]),
});
export type SourceClassificationIssue = typeof SourceClassificationIssue.Type;

const validClassification = Schema.is(Classification);

export const validateSourceClassification = (
  input: SourceClassificationInput,
  previous?: SourceClassification,
): readonly SourceClassificationIssue[] => {
  const { classification, reason } = input;
  if (!validClassification(classification))
    return [{ key: "classification", code: "classification.invalid" }];
  if (previous !== undefined && previous !== classification && reason.trim() === "")
    return [{ key: "reason", code: "reason.required" }];
  return [];
};

const Fingerprint = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/));
const Event = Schema.Struct({
  target: Schema.Literals(["text", "original"]),
  path: Schema.optionalKey(Schema.String),
  at: utcMoment,
  previous: Schema.NullOr(Classification),
  classification: Classification,
  reviewed: Schema.Boolean,
  fingerprint: Fingerprint,
  reason: Schema.optionalKey(Schema.String),
});

export type SourceClassificationEvent = typeof Event.Type;

const decode = Schema.decodeUnknownOption(Event);

const decodeEvent = (raw: unknown): SourceClassificationEvent | undefined => {
  if (typeof raw !== "string") return undefined;
  try {
    return Option.getOrUndefined(decode(JSON.parse(raw)));
  } catch {
    return undefined;
  }
};

const eventKey = ({ target, path }: SourceClassificationEvent): string | undefined => {
  if (target === "text") return path === undefined ? "" : undefined;
  return path === undefined || path.trim() === "" ? undefined : path;
};

const consistentStep = (
  event: SourceClassificationEvent,
  previous: SourceClassification | null,
): boolean => {
  if (event.previous !== previous) return false;
  if (event.reviewed) return event.classification === "information" && previous === "information";
  return (
    previous === null || (event.classification !== previous && (event.reason?.trim() ?? "") !== "")
  );
};

/** A malformed transition must never revive earlier permission to reuse the source. */
export const parseSourceClassificationHistory = (
  raw: unknown,
): readonly SourceClassificationEvent[] | undefined => {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return undefined;
  const latest = new Map<string, SourceClassification>();
  const history: SourceClassificationEvent[] = [];
  for (const encoded of raw) {
    const event = decodeEvent(encoded);
    if (event === undefined) return undefined;
    const key = eventKey(event);
    if (key === undefined || !consistentStep(event, latest.get(key) ?? null)) return undefined;
    history.push(event);
    latest.set(key, event.classification);
  }
  return history;
};

export const eventsForSourceTarget = (
  history: readonly SourceClassificationEvent[],
  target: SourceClassificationTarget,
): readonly SourceClassificationEvent[] =>
  history.filter((event) => eventKey(event) === (target.kind === "text" ? "" : target.path));

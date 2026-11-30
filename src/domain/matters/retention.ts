import { Option, Schema } from "effect";
import { utcMoment } from "../notes";

export const RETENTION_REASONS = ["unnecessary", "incorrect", "required", "other"] as const;
const Reason = Schema.Literals(RETENTION_REASONS);
const Decision = Schema.Literals(["retain", "remove"]);

export type RetentionReason = typeof Reason.Type;
export type RetentionDecision = {
  readonly decision: typeof Decision.Type;
  readonly reason: RetentionReason;
  readonly confirmed: boolean;
};

export const validateRetentionDecision = (input: {
  readonly decision: string;
  readonly reason: string;
  readonly confirmed: boolean;
}): "decision" | "reason" | "confirmation" | undefined => {
  if (!Schema.is(Decision)(input.decision)) return "decision";
  if (!Schema.is(Reason)(input.reason)) return "reason";
  return input.confirmed === true ? undefined : "confirmation";
};

const EntryId = Schema.String.check(Schema.isPattern(/^[a-f0-9]{8}$/i));
export const validRetentionEntryId = Schema.is(EntryId);
const RetentionEvent = Schema.Struct({
  target: Schema.Literals(["source-text", "history-text", "original"]),
  entry_id: Schema.optionalKey(EntryId),
  decision: Decision,
  reason: Reason,
  at: utcMoment,
});

const decodeEvent = Schema.decodeUnknownOption(RetentionEvent, { onExcessProperty: "error" });

const readEvent = (item: unknown) => {
  if (typeof item !== "string") return undefined;
  try {
    const event = Option.getOrUndefined(decodeEvent(JSON.parse(item)));
    if (event === undefined || (event.target === "history-text") !== (event.entry_id !== undefined))
      return undefined;
    return event;
  } catch {
    return undefined;
  }
};

/** An audit entry carries identifiers and category codes, never the removed content or path. */
export const parseRetentionHistory = (
  raw: unknown,
): readonly (typeof RetentionEvent.Type)[] | undefined => {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return undefined;
  const events = [];
  for (const item of raw) {
    const event = readEvent(item);
    if (event === undefined) return undefined;
    events.push(event);
  }
  return events;
};

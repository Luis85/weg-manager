import { Schema } from "effect";
import { matterType, URGENCIES, URGENCY_REASONS, type MatterValues } from "./matter-type";
import { canRecordReaction } from "./reaction";

export type MatterUrgencyInput = {
  readonly urgency: string;
  readonly reason: string;
  readonly note: string;
};

export const MatterUrgencyIssue = Schema.Struct({
  key: Schema.Literals(["urgency", "reason", "note"]),
  code: Schema.Literals([
    "urgency.invalid",
    "reason.required",
    "reason.invalid",
    "note.required",
    "note.invalid",
  ]),
});
export type MatterUrgencyIssue = typeof MatterUrgencyIssue.Type;

/** Urgency changes only active work, independent of its due date or follow-up. */
export const canSetMatterUrgency = canRecordReaction;

const validNote = Schema.is(matterType.fields.urgency_note.schema);

const reasonIssue = (reason: string): MatterUrgencyIssue | undefined => {
  if (reason === "") return { key: "reason", code: "reason.required" };
  return URGENCY_REASONS.some((known) => known === reason)
    ? undefined
    : { key: "reason", code: "reason.invalid" };
};

const noteIssue = (note: string, required: boolean): MatterUrgencyIssue | undefined => {
  if (note === "") return required ? { key: "note", code: "note.required" } : undefined;
  return validNote(note) ? undefined : { key: "note", code: "note.invalid" };
};

/** A reset removes the whole manual indication; deferral and other reasons need an explanation. */
export const validateMatterUrgency = (input: MatterUrgencyInput): readonly MatterUrgencyIssue[] => {
  const { urgency, reason, note } = input;
  if (urgency === "") return [];
  if (!URGENCIES.some((known) => known === urgency))
    return [{ key: "urgency", code: "urgency.invalid" }];
  const issues = [
    urgency === "urgent" ? reasonIssue(reason) : undefined,
    noteIssue(note.trim(), urgency === "deferred" || reason === "other"),
  ];
  return issues.filter((issue) => issue !== undefined);
};

/** A note authored outside the plugin has an effect only when it meets the same rules. */
export const effectiveMatterUrgency = ({
  urgency,
  urgency_reason,
  urgency_note,
}: Partial<Pick<MatterValues, "urgency" | "urgency_reason" | "urgency_note">>) =>
  urgency !== undefined &&
  validateMatterUrgency({ urgency, reason: urgency_reason ?? "", note: urgency_note ?? "" })
    .length === 0
    ? urgency
    : undefined;

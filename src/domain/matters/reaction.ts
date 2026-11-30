import { Schema } from "effect";
import { isCalendarDate, parseRecordId } from "../notes";
import { validateEntry } from "./history";
import { matterType, type MatterValues } from "./matter-type";

/** The incoming events a person can classify (PBI-23). */
export const REACTION_KINDS = [
  "acknowledgement",
  "reply",
  "new_date",
  "partial",
  "fulfilment",
] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];

export type ReactionInput = {
  readonly kind: string;
  readonly text: string;
  readonly occurredOn: string;
  readonly sourceId: string;
  readonly sourceOrigin: string;
  readonly dueOn: string;
  readonly remaining: string;
  readonly confirmed: boolean;
};

export const ReactionIssue = Schema.Struct({
  key: Schema.Literals([
    "kind",
    "text",
    "occurredOn",
    "sourceId",
    "sourceOrigin",
    "dueOn",
    "remaining",
    "confirmed",
  ]),
  code: Schema.Literals([
    "kind.invalid",
    "text.missing",
    "text.invalid",
    "occurred-on.invalid",
    "occurred-on.required",
    "occurred-on.future",
    "source.required",
    "source.exclusive",
    "source.invalid",
    "source-origin.invalid",
    "due-on.required",
    "due-on.invalid",
    "remaining.required",
    "remaining.invalid",
    "confirmation.required",
  ]),
});
export type ReactionIssue = typeof ReactionIssue.Type;

export const canRecordReaction = (
  values: Partial<Pick<MatterValues, "status" | "split_into_ids" | "merged_into_id">>,
): boolean =>
  (values.status === "open" || values.status === "unclear") &&
  (values.split_into_ids?.length ?? 0) === 0 &&
  values.merged_into_id === undefined;

/** A new promise must not replace an independent deadline. */
export const canAcceptReactionDate = (
  values: Partial<Pick<MatterValues, "kind" | "due_kind">>,
): boolean =>
  values.kind !== "board_deadline" &&
  values.kind !== "legal_deadline" &&
  values.due_kind !== "contractual" &&
  values.due_kind !== "formal_deadline";

const validOrigin = Schema.is(matterType.fields.due_source.schema);

const linkedProofIssue = (id: string, origin: string): ReactionIssue | undefined => {
  if (origin !== "") return { key: "sourceOrigin", code: "source.exclusive" };
  return parseRecordId(id)?.type === "source"
    ? undefined
    : { key: "sourceId", code: "source.invalid" };
};

const sourceIssue = ({ sourceId, sourceOrigin }: ReactionInput): ReactionIssue | undefined => {
  const id = sourceId.trim();
  const origin = sourceOrigin.trim();
  if (id !== "") return linkedProofIssue(id, origin);
  if (origin === "") return { key: "sourceOrigin", code: "source.required" };
  return validOrigin(origin) ? undefined : { key: "sourceOrigin", code: "source-origin.invalid" };
};

const occurredIssue = (
  input: ReactionInput,
  today: string | undefined,
): ReactionIssue | undefined => {
  const day = input.occurredOn.trim();
  if (day === "")
    return input.kind === "fulfilment"
      ? { key: "occurredOn", code: "occurred-on.required" }
      : undefined;
  if (!isCalendarDate(day)) return { key: "occurredOn", code: "occurred-on.invalid" };
  return today !== undefined && day > today
    ? { key: "occurredOn", code: "occurred-on.future" }
    : undefined;
};

const dueIssue = (input: ReactionInput): ReactionIssue | undefined => {
  if (input.kind !== "new_date") return undefined;
  const due = input.dueOn.trim();
  if (due === "") return { key: "dueOn", code: "due-on.required" };
  return isCalendarDate(due) ? undefined : { key: "dueOn", code: "due-on.invalid" };
};

const remainingIssue = (input: ReactionInput): ReactionIssue | undefined => {
  if (input.kind !== "partial") return undefined;
  const [issue] = validateEntry({ text: input.remaining, occurred_on: "" });
  if (issue === undefined) return undefined;
  return {
    key: "remaining",
    code: issue === "text.missing" ? "remaining.required" : "remaining.invalid",
  };
};

const confirmationIssue = ({ kind, confirmed }: ReactionInput): ReactionIssue | undefined =>
  confirmed !== true && (kind === "new_date" || kind === "fulfilment")
    ? { key: "confirmed", code: "confirmation.required" }
    : undefined;

export const validateReaction = (
  input: ReactionInput,
  today?: string,
): readonly ReactionIssue[] => {
  const [textIssue] = validateEntry({ text: input.text, occurred_on: "" });
  const issues: (ReactionIssue | undefined)[] = [
    REACTION_KINDS.some((kind) => kind === input.kind)
      ? undefined
      : { key: "kind", code: "kind.invalid" },
    textIssue === "text.missing" || textIssue === "text.invalid"
      ? { key: "text", code: textIssue }
      : undefined,
    occurredIssue(input, today),
    sourceIssue(input),
    dueIssue(input),
    remainingIssue(input),
    confirmationIssue(input),
  ];
  return issues.filter((issue) => issue !== undefined);
};

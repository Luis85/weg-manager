import { Schema } from "effect";
import { TEXT_MAX_LENGTH } from "../matters";
import {
  checkbox,
  date,
  defineNoteType,
  lineOfText,
  parseRecordId,
  reference,
  references,
  required,
  text,
  utcMoment,
  type PartialValues,
} from "../notes";
import { BUSINESS_TIME_ZONE, localDay } from "../shell";

export const HANDOVER_FOCUS_LIMIT = 3;
const SLOTS = [1, 2, HANDOVER_FOCUS_LIMIT] as const;
const FocusText = lineOfText(TEXT_MAX_LENGTH);
const focus = () => text({ schema: FocusText, issue: "focus.invalid" });

/** A confirmed weekly handover, one note per deliberate confirmation (DV-15). */
export const handoverType = defineNoteType({
  type: "handover",
  version: 1,
  folder: "Übergaben",
  fields: {
    title: required(text({ schema: lineOfText(TEXT_MAX_LENGTH), issue: "title.invalid" })),
    ended_on: required(date()),
    confirmed_at: required(text({ schema: utcMoment, issue: "confirmed-at.invalid" })),
    flow: required(text({ schema: Schema.Literal("week"), issue: "flow.invalid" })),
    confirmed: required(checkbox({ schema: Schema.Literal(true), issue: "confirmed.invalid" })),
    community_ids: required(references("community")),
    focus_1: focus(),
    focus_1_community_id: reference("community"),
    focus_1_matter_id: reference("matter"),
    focus_2: focus(),
    focus_2_community_id: reference("community"),
    focus_2_matter_id: reference("matter"),
    focus_3: focus(),
    focus_3_community_id: reference("community"),
    focus_3_matter_id: reference("matter"),
  },
  migrations: {},
});

export type HandoverFields = typeof handoverType.fields;
type HandoverValues = PartialValues<HandoverFields>;

type FormFocus = { readonly text: string; readonly communityId: string; readonly matterId: string };

export type HandoverInput = {
  readonly focuses: readonly FormFocus[];
  readonly context: string;
  /** Only required when context is written without a focus. */
  readonly communityId: string;
};

export type HandoverFocus = {
  readonly text: string;
  readonly communityId: string;
  readonly matterId?: string;
};

export const HandoverIssue = Schema.Struct({
  key: Schema.Literals([
    "focuses",
    "text",
    "focusCommunityId",
    "matterId",
    "communityId",
    "context",
  ]),
  index: Schema.UndefinedOr(Schema.Number),
  code: Schema.Literals([
    "focus.too-many",
    "focus.text.required",
    "focus.text.invalid",
    "focus.community.required",
    "focus.community.invalid",
    "focus.matter.invalid",
    "community.required",
    "community.invalid",
    "handover.empty",
  ]),
});
export type HandoverIssue = typeof HandoverIssue.Type;

const fitsFocus = Schema.is(FocusText);

const focusTextIssue = (value: string, index: number): HandoverIssue | undefined => {
  const trimmed = value.trim();
  if (trimmed === "") return { key: "text", index, code: "focus.text.required" };
  return fitsFocus(trimmed) ? undefined : { key: "text", index, code: "focus.text.invalid" };
};

const focusReferenceIssue = (
  { communityId, matterId }: FormFocus,
  index: number,
): HandoverIssue | undefined => {
  const community = communityId.trim();
  const matter = matterId.trim();
  if (community !== "" && parseRecordId(community)?.type !== "community")
    return { key: "focusCommunityId", index, code: "focus.community.invalid" };
  if (matter !== "" && parseRecordId(matter)?.type !== "matter")
    return { key: "matterId", index, code: "focus.matter.invalid" };
  return community === "" && matter === ""
    ? { key: "focusCommunityId", index, code: "focus.community.required" }
    : undefined;
};

const contextIssue = (input: HandoverInput): HandoverIssue | undefined => {
  if (input.focuses.length > 0) return undefined;
  const community = input.communityId.trim();
  const index = undefined;
  if (input.context.trim() === "") return { key: "context", index, code: "handover.empty" };
  if (community === "") return { key: "communityId", index, code: "community.required" };
  return parseRecordId(community)?.type === "community"
    ? undefined
    : { key: "communityId", index, code: "community.invalid" };
};

export const validateHandover = (input: HandoverInput): readonly HandoverIssue[] => {
  if (input.focuses.length > HANDOVER_FOCUS_LIMIT)
    return [{ key: "focuses", index: undefined, code: "focus.too-many" }];
  return [
    contextIssue(input),
    ...input.focuses.flatMap((each, index) => [
      focusTextIssue(each.text, index),
      focusReferenceIssue(each, index),
    ]),
  ].filter((issue) => issue !== undefined);
};

const keysFor = (slot: (typeof SLOTS)[number]) => ({
  text: `focus_${slot}` as const,
  community: `focus_${slot}_community_id` as const,
  matter: `focus_${slot}_matter_id` as const,
});

export const flattenHandoverFocuses = (items: readonly HandoverFocus[]) =>
  Object.fromEntries(
    SLOTS.flatMap((slot) => {
      const item = items[slot - 1];
      if (item === undefined) return [];
      const keys = keysFor(slot);
      return [
        [keys.text, item.text],
        [keys.community, item.communityId],
        [keys.matter, item.matterId],
      ];
    }),
  );

const focusAt = (
  values: HandoverValues,
  slot: (typeof SLOTS)[number],
): HandoverFocus[] | undefined => {
  const keys = keysFor(slot);
  const textValue = values[keys.text];
  const communityId = values[keys.community];
  const matterId = values[keys.matter];
  if (textValue === undefined && communityId === undefined && matterId === undefined) return [];
  if (textValue === undefined || communityId === undefined) return undefined;
  return [{ text: textValue, communityId, ...(matterId === undefined ? {} : { matterId }) }];
};

export const handoverDay = (instant: number): string =>
  localDay(new Date(instant), BUSINESS_TIME_ZONE);

const confirmedInstant = (values: HandoverValues, now: number): number | undefined => {
  if (values.confirmed !== true || values.flow !== "week" || values.confirmed_at === undefined)
    return undefined;
  const instant = Date.parse(values.confirmed_at);
  return Number.isFinite(instant) && instant <= now && handoverDay(instant) === values.ended_on
    ? instant
    : undefined;
};

const focusesIn = (values: HandoverValues): readonly HandoverFocus[] | undefined => {
  const slots = SLOTS.map((slot) => focusAt(values, slot));
  return slots.some((slot) => slot === undefined) ? undefined : slots.flatMap((slot) => slot ?? []);
};

const coherentScope = (communityIds: readonly string[], focuses: readonly HandoverFocus[]) => {
  if (focuses.length === 0) return communityIds.length === 1;
  const covered = new Set(focuses.map(({ communityId }) => communityId));
  return covered.size === communityIds.length && communityIds.every((id) => covered.has(id));
};

/** A usable confirmation with coherent exact time and fully scoped slots. */
export const confirmedHandover = (values: HandoverValues, now: number) => {
  const instant = confirmedInstant(values, now);
  const communityIds = values.community_ids;
  if (instant === undefined || communityIds === undefined || communityIds.length === 0)
    return undefined;
  if (new Set(communityIds).size !== communityIds.length) return undefined;
  const focuses = focusesIn(values);
  if (focuses === undefined || !coherentScope(communityIds, focuses)) return undefined;
  return {
    instant,
    endedOn: handoverDay(instant),
    confirmedAt: new Date(instant).toISOString(),
    communityIds,
    focuses,
  };
};

import { Schema } from "effect";
import {
  defineNoteType,
  draftValues,
  lineOfText,
  reference,
  references,
  required,
  text,
  type FormDraft,
  type FormInput,
} from "../notes";

/** The stable option identifiers and flat properties on a decision card (DV-07). */
const optionSlot = <const N extends 1 | 2 | 3 | 4>(number: N) => ({
  id: `option_${number}` as const,
  label: `option_${number}_label` as const,
  detail: `option_${number}_detail` as const,
  consequences: `option_${number}_consequences` as const,
});

export const DECISION_OPTION_SLOTS = [
  optionSlot(1),
  optionSlot(2),
  optionSlot(3),
  optionSlot(4),
] as const;

type OptionSlot = (typeof DECISION_OPTION_SLOTS)[number];
type OptionKey = OptionSlot["label" | "detail" | "consequences"];

const optionText = text();
const optionFields = Object.fromEntries(
  DECISION_OPTION_SLOTS.flatMap(({ label, detail, consequences }) =>
    [label, detail, consequences].map((key) => [key, optionText]),
  ),
) as Readonly<Record<OptionKey, typeof optionText>>;

const matterReferences = references("matter");

/** The editable decision card for a matter in the week view (PBI-15, DV-07). */
export const decisionCardType = defineNoteType({
  type: "decision-card",
  version: 1,
  folder: "Entscheidungskarten",
  fields: {
    community_id: required(reference("community")),
    matter_ids: required({
      ...matterReferences,
      schema: matterReferences.schema.check(Schema.isMinLength(1)),
    }),
    title: required(text({ schema: lineOfText(300), issue: "title.invalid" })),
    context: text(),
    context_source_ids: references("source"),
    uncertainty: text(),
    ...optionFields,
    recommendation: text({
      schema: Schema.Literals(DECISION_OPTION_SLOTS.map(({ id }) => id)),
      issue: "recommendation.unknown",
    }),
    recommendation_source_ids: references("source"),
    draft: text(),
    resolution_draft: text(),
    resolution_source_id: reference("source"),
    status: required(
      text({
        schema: Schema.Literals(["open", "decided", "deferred", "parked"]),
        issue: "status.unknown",
      }),
    ),
  },
  migrations: {},
});

export type DecisionCardFields = typeof decisionCardType.fields;
export type DecisionCardInput = FormInput<DecisionCardFields>;

type DecisionCardKey = (typeof decisionCardType.keys)[number];
type DecisionCardDraft = FormDraft<DecisionCardFields>;

/** A field that needs attention before the decision card can be saved. */
export const DecisionCardIssue = Schema.Struct({
  key: Schema.Literals(decisionCardType.keys),
  code: Schema.Literals([
    "field.missing",
    "field.reference",
    "field.references",
    "field.text",
    "title.invalid",
    "option.label-required",
    "option.consequences-required",
    "recommendation.unknown",
    "recommendation.option-missing",
    "decision.reference-unavailable",
    "status.unknown",
  ]),
});
export type DecisionCardIssue = typeof DecisionCardIssue.Type;

export const decisionCardValues = (input: DecisionCardInput) =>
  draftValues(decisionCardType, input);

const optionIssues = (
  draft: DecisionCardDraft,
  { label, detail, consequences }: OptionSlot,
): DecisionCardIssue[] => {
  if (
    draft[label] === undefined &&
    draft[detail] === undefined &&
    draft[consequences] === undefined
  ) {
    return [];
  }
  const issues: DecisionCardIssue[] = [];
  if (draft[label] === undefined) issues.push({ key: label, code: "option.label-required" });
  if (draft[consequences] === undefined) {
    issues.push({ key: consequences, code: "option.consequences-required" });
  }
  return issues;
};

const recommendationIssues = (draft: DecisionCardDraft): DecisionCardIssue[] => {
  const slot = DECISION_OPTION_SLOTS.find(({ id }) => id === draft.recommendation);
  if (
    slot === undefined ||
    (draft[slot.label] !== undefined && draft[slot.consequences] !== undefined)
  ) {
    return [];
  }
  return [{ key: "recommendation", code: "recommendation.option-missing" }];
};

/** A draft has any number of real options, each with a label and consequences when entered. */
export const validateDecisionCard = (input: DecisionCardInput): readonly DecisionCardIssue[] => {
  const draft = decisionCardValues(input);
  const fields = decisionCardType.check(draft).map(({ key, code }) => ({
    // The codec reports only declared keys.
    key: key as DecisionCardKey,
    code,
  }));
  return [
    ...fields,
    ...DECISION_OPTION_SLOTS.flatMap((slot) => optionIssues(draft, slot)),
    ...recommendationIssues(draft),
  ];
};

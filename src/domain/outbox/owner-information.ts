import { Schema, Struct } from "effect";
import { TEXT_MAX_LENGTH } from "../matters";
import {
  defineNoteType,
  draftValues,
  formInput,
  lineOfText,
  list,
  reference,
  references,
  required,
  text,
  type FormInput,
  type PartialValues,
  type RecordValues,
} from "../notes";

const unique = Schema.makeFilter(
  (values: readonly string[]) => new Set(values).size === values.length,
);
const matterReferences = references("matter");
const ReviewProof = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/));
const reviews = ["review_de", "review_en"] as const;

/** Both manual language versions and the shared facts belong to one community's owner audience. */
export const ownerInformationType = defineNoteType({
  type: "owner-information",
  version: 1,
  folder: "Eigentümerinformationen",
  fields: {
    title: required(text({ schema: lineOfText(TEXT_MAX_LENGTH), issue: "title.invalid" })),
    community_id: required(reference("community")),
    matter_ids: { ...matterReferences, schema: matterReferences.schema.check(unique) },
    attachment_paths: list({ schema: Schema.Array(Schema.String).check(unique) }),
    facts: text(),
    deadlines: text(),
    actions: text(),
    text_de: text(),
    text_en: text(),
    review_de: text({ schema: ReviewProof, issue: "review.invalid" }),
    review_en: text({ schema: ReviewProof, issue: "review.invalid" }),
  },
  migrations: {},
});

export type OwnerInformationFields = typeof ownerInformationType.fields;
export type OwnerInformationInput = Omit<
  FormInput<OwnerInformationFields>,
  (typeof reviews)[number]
>;

type OwnerInformationKey = (typeof ownerInformationType.keys)[number];

export const OwnerInformationIssue = Schema.Struct({
  key: Schema.Literals(ownerInformationType.keys),
  code: Schema.Literals([
    "field.missing",
    "field.reference",
    "field.references",
    "field.list",
    "field.text",
    "title.invalid",
    "review.invalid",
  ]),
});
export type OwnerInformationIssue = typeof OwnerInformationIssue.Type;

export const ownerInformationValues = (input: OwnerInformationInput) =>
  draftValues(ownerInformationType, { ...input, review_de: "", review_en: "" });

export const validateOwnerInformationInput = (
  input: OwnerInformationInput,
): readonly OwnerInformationIssue[] =>
  ownerInformationType.check(ownerInformationValues(input)).map(({ key, code }) => ({
    // The codec only reports declared keys.
    key: key as OwnerInformationKey,
    code,
  }));

/** The exact user-authored fields from decoded note values, with empty form defaults. */
export const ownerInformationContent = (
  values: PartialValues<OwnerInformationFields> | RecordValues<OwnerInformationFields>,
): OwnerInformationInput => Struct.omit(formInput(ownerInformationType, values), reviews);

const authoredKeys = ownerInformationType.keys.filter(
  (key) => key !== "review_de" && key !== "review_en",
);

/** The stable order and record identity prevent a proof being reused for another draft. */
export const ownerInformationRevision = (id: string, content: OwnerInformationInput): string =>
  JSON.stringify([ownerInformationType.version, id, authoredKeys.map((key) => content[key])]);

export const canReviewOwnerInformation = (input: OwnerInformationInput): boolean =>
  input.text_de.trim() !== "" &&
  input.text_en.trim() !== "" &&
  [input.facts, input.deadlines, input.actions].some((value) => value.trim() !== "");

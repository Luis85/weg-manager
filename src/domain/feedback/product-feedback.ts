import { Schema } from "effect";
import {
  defineNoteType,
  lineOfText,
  list,
  required,
  text as noteTextField,
  trimmedValues,
  type FormInput,
} from "../notes";

const FLOW_MAX = 160;
const VERSION_MAX = 80;
const TEXT_MAX = 4000;
const NOTE_TYPE = "product-feedback";
const recordFields = [
  "flow",
  "observation",
  "expectation",
  "impact",
  "version",
  "external_ref",
] as const;
export const feedbackFormFields = recordFields;
const hasText = (value: string, limit: number) => value.trim() !== "" && value.length <= limit;

const validLink = (value: string): boolean => {
  if (!/^https?:\/\/\S+$/iu.test(value) || value.length > 2000) return false;
  try {
    const url = new URL(value);
    return url.hostname !== "" && url.username === "" && url.password === "";
  } catch {
    return false;
  }
};

const versionSchema = lineOfText(VERSION_MAX);
const validVersion = Schema.is(versionSchema);
const narrative = noteTextField({
  schema: Schema.String.check(Schema.makeFilter((value) => hasText(value, TEXT_MAX))),
  issue: "feedback.text",
});

export type ReassessmentInput = { readonly version: string; readonly text: string };
const normalizedReassessment = ({ version, text }: ReassessmentInput) => ({
  version: version.trim(),
  text: text.replace(/\r\n?/gu, "\n").trim(),
});

export const isValidReassessment = (input: ReassessmentInput): boolean => {
  const { version, text } = normalizedReassessment(input);
  return validVersion(version) && hasText(text, TEXT_MAX);
};

export const reassessmentValue = (input: ReassessmentInput) => {
  const { version, text } = normalizedReassessment(input);
  return `${version}\n${text}`;
};

export const splitReassessment = (value: string): ReassessmentInput => {
  const boundary = value.indexOf("\n");
  return boundary < 0
    ? { version: value, text: "" }
    : { version: value.slice(0, boundary), text: value.slice(boundary + 1) };
};

export const productFeedbackType = defineNoteType({
  type: NOTE_TYPE,
  version: 1,
  folder: "Produktfeedback",
  fields: {
    flow: required(noteTextField({ schema: lineOfText(FLOW_MAX), issue: "feedback.flow" })),
    observation: required(narrative),
    expectation: required(narrative),
    impact: required(narrative),
    version: noteTextField({ schema: versionSchema, issue: "feedback.version" }),
    external_ref: noteTextField({
      schema: Schema.String.check(Schema.makeFilter(validLink)),
      issue: "feedback.link",
    }),
    reassessments: list({
      schema: Schema.Array(Schema.String).check(
        Schema.makeFilter((entries) =>
          entries.every((entry) => isValidReassessment(splitReassessment(entry))),
        ),
      ),
      issue: "feedback.reassessments",
    }),
  },
  migrations: {},
});

type Fields = typeof productFeedbackType.fields;
export type ProductFeedbackInput = Omit<FormInput<Fields>, "reassessments">;

export const ProductFeedbackFieldIssue = Schema.Struct({
  key: Schema.String,
  code: Schema.Literals([
    "field.missing",
    "feedback.flow",
    "feedback.text",
    "feedback.version",
    "feedback.link",
    "feedback.reassessments",
  ]),
});
export type ProductFeedbackFieldIssue = typeof ProductFeedbackFieldIssue.Type;

// An explicit list keeps reassessments out of the editable fields of the standard form.
export const feedbackValues = ({
  flow,
  observation,
  expectation,
  impact,
  version,
  external_ref,
}: ProductFeedbackInput) =>
  trimmedValues({ flow, observation, expectation, impact, version, external_ref });

export const validFeedbackDraft = (value: string): boolean => hasText(value, TEXT_MAX);

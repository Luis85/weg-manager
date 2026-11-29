import { Schema } from "effect";
import { TEXT_MAX_LENGTH } from "../matters";
import {
  date,
  defineNoteType,
  isCalendarDate,
  lineOfText,
  list,
  reference,
  references,
  required,
  text,
  type PartialValues,
  type RecordValues,
} from "../notes";
import type { BundleLanguage } from "./message-bundle";

export const DISPATCH_CHANNELS = ["mail", "letter", "portal", "phone", "other"] as const;
const Channel = Schema.Literals(DISPATCH_CHANNELS);
const Title = lineOfText(TEXT_MAX_LENGTH);
const RecipientLabel = lineOfText(TEXT_MAX_LENGTH);

/** The explicitly confirmed historical text and address scope of one actual manual dispatch. */
export const dispatchType = defineNoteType({
  type: "dispatch",
  version: 1,
  folder: "Versandnachweise",
  fields: {
    title: required(text({ schema: Title, issue: "title.invalid" })),
    community_id: required(reference("community")),
    matter_ids: references("matter"),
    message_bundle_id: reference("message-bundle"),
    owner_information_id: reference("owner-information"),
    resend_of_id: reference("dispatch"),
    sent_on: required(date()),
    channel: required(text({ schema: Channel, issue: "channel.invalid" })),
    recipient_id: reference("contact"),
    recipient_label: required(text({ schema: RecipientLabel, issue: "recipient.invalid" })),
    text: text(),
    text_de: text(),
    text_en: text(),
    attachment_paths: list(),
    message_ref: text(),
    note: text(),
  },
  migrations: {},
});

export const validDispatchCorrection = (remark: string): boolean => remark.trim() !== "";

/** A separate local annotation on a historical receipt. */
export const dispatchCorrectionType = defineNoteType({
  type: "dispatch-correction",
  version: 1,
  folder: "Versandkorrekturen",
  fields: {
    title: required(text({ schema: Title, issue: "title.invalid" })),
    community_id: required(reference("community")),
    dispatch_id: required(reference("dispatch")),
    corrected_on: required(date()),
    remark: required(
      text({
        schema: Schema.String.check(Schema.makeFilter(validDispatchCorrection)),
        issue: "correction.required",
      }),
    ),
  },
  migrations: {},
});

export type DispatchInput = {
  readonly sentOn: string;
  readonly channel: string;
  readonly recipientConfirmed: boolean;
  readonly recipientLabel: string;
  readonly languages: readonly string[];
  readonly messageRef: string;
  readonly note: string;
};

export const DispatchIssue = Schema.Struct({
  key: Schema.Literals([
    "sentOn",
    "channel",
    "recipientConfirmed",
    "recipientLabel",
    "languages",
    "remark",
  ]),
  code: Schema.Literals([
    "date.invalid",
    "date.future",
    "channel.invalid",
    "recipient.confirmation-required",
    "recipient.invalid",
    "versions.invalid",
    "correction.required",
  ]),
});
export type DispatchIssue = typeof DispatchIssue.Type;

type DispatchChoices = {
  readonly recipient: { readonly kind: "contact" | "owner-circle" };
  readonly texts: readonly { readonly language: BundleLanguage }[];
};

const dateIssue = (sentOn: string, today: string): DispatchIssue | undefined => {
  if (!isCalendarDate(sentOn)) return { key: "sentOn", code: "date.invalid" };
  return sentOn > today ? { key: "sentOn", code: "date.future" } : undefined;
};

const recipientIssue = (
  input: DispatchInput,
  choices: DispatchChoices,
): DispatchIssue | undefined => {
  if (choices.recipient.kind === "contact") {
    return input.recipientConfirmed
      ? undefined
      : {
          key: "recipientConfirmed",
          code: "recipient.confirmation-required",
        };
  }
  const label = input.recipientLabel.trim();
  return Schema.is(RecipientLabel)(label) && !/[@＠]/.test(label)
    ? undefined
    : { key: "recipientLabel", code: "recipient.invalid" };
};

const ownerVersions = (languages: readonly string[], choices: DispatchChoices): boolean =>
  languages.length > 0 &&
  new Set(languages).size === languages.length &&
  languages.every((language) => choices.texts.some((choice) => choice.language === language));

const versionsAreAvailable = (languages: readonly string[], choices: DispatchChoices): boolean =>
  choices.recipient.kind === "contact" ? languages.length === 0 : ownerVersions(languages, choices);

export const validateDispatchInput = (
  input: DispatchInput,
  today: string,
  choices: DispatchChoices,
): readonly DispatchIssue[] => {
  const issues: (DispatchIssue | undefined)[] = [
    dateIssue(input.sentOn, today),
    Schema.is(Channel)(input.channel) ? undefined : { key: "channel", code: "channel.invalid" },
    recipientIssue(input, choices),
    versionsAreAvailable(input.languages, choices)
      ? undefined
      : { key: "languages", code: "versions.invalid" },
  ];
  return issues.filter((issue) => issue !== undefined);
};

export type DispatchFields = typeof dispatchType.fields;
type Evidence = PartialValues<DispatchFields> | RecordValues<DispatchFields>;

export type DispatchOrigin = {
  readonly kind: "message-bundle" | "owner-information";
  readonly id: string;
};

const finishedText = (value: string | undefined): boolean => (value?.trim() ?? "") !== "";

const bundleEvidence = (value: Evidence): boolean =>
  value.recipient_id !== undefined &&
  finishedText(value.text) &&
  value.text_de === undefined &&
  value.text_en === undefined;

const ownerEvidence = (value: Evidence): boolean =>
  value.recipient_id === undefined &&
  value.text === undefined &&
  value.recipient_label !== undefined &&
  !/[@＠]/.test(value.recipient_label) &&
  (finishedText(value.text_de) || finishedText(value.text_en));

/** A dispatch has exactly one kind of source, recipient and reviewed text snapshot. */
export const dispatchOriginOf = (value: Evidence): DispatchOrigin | undefined => {
  if (value.message_bundle_id !== undefined) {
    return value.owner_information_id === undefined && bundleEvidence(value)
      ? { kind: "message-bundle", id: value.message_bundle_id }
      : undefined;
  }
  return value.owner_information_id !== undefined && ownerEvidence(value)
    ? { kind: "owner-information", id: value.owner_information_id }
    : undefined;
};

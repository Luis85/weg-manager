import { Schema } from "effect";
import {
  date,
  defineNoteType,
  draftValues,
  lineOfText,
  number,
  reference,
  required,
  text,
  type FormInput,
} from "../notes";

export const OFFER_PRICE_BASES = ["net", "gross", "unknown"] as const;
const VERSION_LENGTH = 120;
const EXCLUSIONS_LENGTH = 3000;
const PREFERENCE_REASON_LENGTH = 2000;
const AMOUNT_FORMAT = /^\d+(?:[.,]\d{1,2})?$/u;

const validAmount = (value: number) =>
  Number.isSafeInteger(Math.round(value * 100)) && AMOUNT_FORMAT.test(String(value));

/** One offer revision for one matter (PBI-38, DV-20). An update creates another note. */
export const offerType = defineNoteType({
  type: "offer",
  version: 1,
  folder: "Angebote",
  fields: {
    community_id: required(reference("community")),
    matter_id: required(reference("matter")),
    supplier_id: required(reference("contact")),
    source_id: required(reference("source")),
    version: required(text({ schema: lineOfText(VERSION_LENGTH), issue: "offer.version" })),
    scope_version: text({ schema: lineOfText(VERSION_LENGTH), issue: "offer.scope-version" }),
    amount_eur: number({
      schema: Schema.Finite.check(Schema.makeFilter(validAmount)),
      issue: "offer.amount",
    }),
    price_basis: text({ schema: Schema.Literals(OFFER_PRICE_BASES), issue: "offer.price-basis" }),
    execution_on: date(),
    valid_until: date(),
    exclusions: text({
      schema: Schema.String.check(Schema.isMaxLength(EXCLUSIONS_LENGTH)),
      issue: "offer.exclusions",
    }),
    supersedes_id: reference("offer"),
  },
  migrations: {},
});

export type OfferFields = typeof offerType.fields;

/** A decimal text field accepts either separator without treating several digits as a grouping. */
export type OfferInput = Omit<FormInput<OfferFields>, "amount_eur"> & {
  readonly amount_eur: string;
};

const enteredAmount = (input: string) => {
  const amount = input.trim();
  if (amount === "") return undefined;
  if (!AMOUNT_FORMAT.test(amount)) return Number.NaN;
  const canonical = amount
    .replace(",", ".")
    .replace(/^0+(?=\d)/u, "")
    .replace(/(\.\d*?)0+$/u, "$1")
    .replace(/\.$/u, "");
  const value = Number(canonical);
  return String(value) === canonical ? value : Number.NaN;
};

export const offerValues = (input: OfferInput) =>
  draftValues(offerType, { ...input, amount_eur: enteredAmount(input.amount_eur) });

export type OfferFieldIssue = ReturnType<typeof offerType.check>[number];

export const validateOffer = (input: OfferInput): readonly OfferFieldIssue[] =>
  offerType.check(offerValues(input)).map(({ key, code }) => ({
    key: key as keyof OfferFields,
    code,
  }));

export const validOfferPreferenceReason = (reason: string): boolean => {
  const clean = reason.trim();
  return clean.length > 0 && clean.length <= PREFERENCE_REASON_LENGTH;
};

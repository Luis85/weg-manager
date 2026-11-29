import { Schema } from "effect";
import { hasOwnerRole, parseRole } from "../contacts";
import { TEXT_MAX_LENGTH } from "../matters";
import {
  defineNoteType,
  lineOfText,
  number,
  parseRecordId,
  reference,
  references,
  required,
  text,
  utcMoment,
  type Frontmatter,
  type PartialValues,
} from "../notes";
import type { DecisionCardFields } from "./decision-card";

const linkedMatters = references("matter");
const recipients = references("contact");

/** One independently editable, unsent message draft for one recipient and confirmation. */
export const messageDraftType = defineNoteType({
  type: "message-draft",
  version: 1,
  folder: "Nachrichtenentwürfe",
  fields: {
    title: required(text({ schema: lineOfText(TEXT_MAX_LENGTH), issue: "title.invalid" })),
    community_id: required(reference("community")),
    decision_card_id: required(reference("decision-card")),
    decision_confirmed_at: required(
      text({ schema: utcMoment, issue: "decision-confirmed-at.invalid" }),
    ),
    decision_choice: required(text()),
    decision_revision: number({ schema: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)) }),
    matter_ids: required({
      ...linkedMatters,
      schema: linkedMatters.schema.check(Schema.isMinLength(1)),
    }),
    recipient_ids: required({
      ...recipients,
      schema: recipients.schema.check(Schema.makeFilter((ids) => ids.length === 1)),
    }),
  },
  migrations: {},
});

type ContactForDraft = {
  readonly roles?: readonly string[] | undefined;
  readonly inactive?: boolean | undefined;
  readonly private?: boolean | undefined;
};

/** A recipient may be chosen by hand only from active contacts assigned to this community. */
export const canReceiveDecisionDraft = (
  contact: ContactForDraft,
  community: string | undefined,
): boolean =>
  community !== undefined &&
  contact.inactive !== true &&
  contact.private !== true &&
  !hasOwnerRole(contact.roles) &&
  (contact.roles ?? []).some((entry) => parseRole(entry)?.community === community);

/** A new draft needs both an explicit recipient and text. */
export const validateFollowUpMessage = (recipientId: string, body: string) => ({
  ...(parseRecordId(recipientId)?.type === "contact" ? {} : { recipientId: "recipient" as const }),
  ...(body.trim() === "" ? { body: "message" as const } : {}),
});

type DecisionRevision = Pick<
  PartialValues<DecisionCardFields>,
  "community_id" | "status" | "decided_at" | "choice" | "confirmation_revision"
>;

const sameOrigin = (provenance: Frontmatter, card: DecisionRevision): boolean =>
  card.community_id === provenance["community_id"] &&
  card.decided_at === provenance["decision_confirmed_at"] &&
  card.choice === provenance["decision_choice"] &&
  (card.confirmation_revision ?? 0) === (provenance["decision_revision"] ?? 0);

/** The original texts and actual sending remain unchanged when a decision is opened or replaced. */
export const followUpState = (
  provenance: Frontmatter,
  card: DecisionRevision | undefined,
): "current" | "needs-review" | "superseded" | undefined => {
  if (typeof provenance["decision_card_id"] !== "string") return undefined;
  if (card === undefined) return "needs-review";
  if (card.status === "withdrawn") return "superseded";
  if (card.decided_at === undefined || card.choice === undefined) return "needs-review";
  if (!sameOrigin(provenance, card)) return "superseded";
  return card.status === "decided" ? "current" : "needs-review";
};

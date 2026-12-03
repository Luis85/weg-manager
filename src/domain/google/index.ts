import { Schema } from "effect";
import { defineNoteType, lineOfText, list, reference, required, text, utcMoment } from "../notes";

const GoogleService = Schema.Literals(["gmail", "drive"]);
export type GoogleService = typeof GoogleService.Type;

const Status = Schema.Literals([
  "pending",
  "confirmed",
  "failed",
  "unknown",
  "partial",
  "manually-sent",
  "manually-not-sent",
]);
export type GoogleAttemptStatus = typeof Status.Type;

export const googleAttemptType = defineNoteType({
  type: "google-attempt",
  version: 1,
  folder: "Google-Übertragungen",
  fields: {
    service: required(text({ schema: GoogleService, issue: "service.invalid" })),
    status: required(text({ schema: Status, issue: "status.invalid" })),
    community_id: required(reference("community")),
    source_id: required(text({ schema: lineOfText(200), issue: "source.invalid" })),
    title: required(text({ schema: lineOfText(250), issue: "title.invalid" })),
    account: required(text({ schema: lineOfText(254), issue: "account.invalid" })),
    account_subject: required(text({ schema: lineOfText(200), issue: "account.invalid" })),
    recipients: required(list()),
    attempted_at: required(text({ schema: utcMoment, issue: "attempted-at.invalid" })),
    message_id: text({ schema: lineOfText(254), issue: "message-id.invalid" }),
    reference: text({ schema: lineOfText(254), issue: "reference.invalid" }),
  },
  migrations: {},
});

const mailbox =
  /^[A-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?)+$/i;
const hasControls = (value: string): boolean =>
  Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });
export const googleRecipients = (value: string): readonly string[] =>
  value.trim() === "" ? [] : value.split(",").map((address) => address.trim());
export const uniqueGoogleRecipients = (addresses: readonly string[]): boolean =>
  addresses.length <= 25 &&
  new Set(addresses.map((item) => item.toLowerCase())).size === addresses.length;
export const validGoogleRecipients = (value: string, needsRecipient: boolean): boolean => {
  const parsed = googleRecipients(value);
  return (
    !hasControls(value) &&
    (!needsRecipient || parsed.length > 0) &&
    uniqueGoogleRecipients(parsed) &&
    parsed.every((address) => address.length <= 254 && mailbox.test(address))
  );
};
export const validGoogleSubject = (value: string): boolean =>
  value.trim() !== "" && value.trim().length <= 250 && !hasControls(value);

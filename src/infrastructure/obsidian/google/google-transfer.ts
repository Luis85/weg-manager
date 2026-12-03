import type { GmailTransfer } from "../../../application/google";
import {
  googleAddress,
  googleFiles,
  googleIdResult,
  googlePost,
  googleRecipients,
  googleRequest,
  rejectedWrite,
} from "./google-transfer-http";
import { gmailRaw } from "./google-transfer-mime";

export { shareDrive } from "./google-transfer-drive";

const MESSAGE_ID = /^<[a-z\d._-]{1,128}@[a-z\d.-]{1,100}>$/iu;

function eligibleMail(mail: GmailTransfer) {
  const recipients = [...mail.to, ...mail.cc, ...mail.bcc];
  return (
    googleAddress(mail.from) &&
    googleRecipients(recipients) &&
    MESSAGE_ID.test(mail.messageId) &&
    mail.subject.length <= 250 &&
    !/[\r\n]/u.test(mail.subject) &&
    new TextEncoder().encode(mail.text).byteLength <= 1_000_000 &&
    googleFiles(mail.attachments)
  );
}

export async function sendGmail(token: string, input: GmailTransfer, request: typeof fetch) {
  if (!eligibleMail(input)) return rejectedWrite;
  const response = await googleRequest(token, request)(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    googlePost({ raw: gmailRaw(input) }),
  );
  return googleIdResult(response);
}

import type { GmailTransfer, GoogleFile } from "../../../application/google";

const encoder = new TextEncoder();
const CRLF = "\r\n";
const BINARY_CHUNK = 8192;

function base64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += BINARY_CHUNK) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + BINARY_CHUNK)));
  }
  return btoa(chunks.join(""));
}

function encodedWord(bytes: readonly number[]): string {
  return `=?UTF-8?B?${base64(Uint8Array.from(bytes))}?=`;
}

function subjectWords(subject: string): string {
  const words: string[] = [];
  let word: number[] = [];
  for (const character of subject) {
    const bytes = encoder.encode(character);
    if (word.length + bytes.length > 39) {
      words.push(encodedWord(word));
      word = [];
    }
    word.push(...bytes);
  }
  if (word.length > 0) words.push(encodedWord(word));
  return words.join(`${CRLF} `);
}

function addressHeader(field: string, addresses: readonly string[]): string {
  if (addresses.length === 0) return "";
  return `${field}: ${addresses.join(`,${CRLF} `)}${CRLF}`;
}

function transferBase64(bytes: Uint8Array): string {
  return base64(bytes).replace(/.{76}(?=.)/gu, `$&${CRLF}`);
}

function fileNameParameter(name: string): string {
  // RFC 2231 continuations keep even long, encoded names inside safe line lengths.
  const parts: string[] = [];
  let part = "UTF-8''";
  for (const byte of encoder.encode(name)) {
    const character = String.fromCharCode(byte);
    const token = /[a-z\d._~-]/iu.test(character)
      ? character
      : `%${byte.toString(16).padStart(2, "0").toUpperCase()}`;
    if (part.length + token.length > 60) {
      parts.push(part);
      part = "";
    }
    part += token;
  }
  parts.push(part);
  if (parts.length === 1) return `filename*=${parts[0]}`;
  return parts.map((value, index) => `filename*${index}*=${value}`).join(`;${CRLF} `);
}

function attachmentPart({ name, bytes }: GoogleFile): string {
  return [
    "Content-Type: application/octet-stream",
    "Content-Transfer-Encoding: base64",
    `Content-Disposition: attachment;${CRLF} ${fileNameParameter(name)}`,
    "",
    transferBase64(bytes),
  ].join(CRLF);
}

function encodedBody(mail: GmailTransfer) {
  const text = mail.text.replace(/\r\n?|\n/gu, CRLF);
  const textPart = [
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    transferBase64(encoder.encode(text)),
  ].join(CRLF);
  if (mail.attachments.length === 0) return textPart;

  // A hyphen does not occur inside standard base64 data, so it cannot collide with these parts.
  const boundary = `wm-${crypto.randomUUID()}`;
  const parts = [textPart, ...mail.attachments.map(attachmentPart)];
  return [
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    ...parts.map((part) => `--${boundary}${CRLF}${part}`),
    `--${boundary}--`,
  ].join(CRLF);
}

export function gmailRaw(mail: GmailTransfer): string {
  const headers =
    addressHeader("From", [mail.from]) +
    addressHeader("To", mail.to) +
    addressHeader("Cc", mail.cc) +
    addressHeader("Bcc", mail.bcc);
  const date = new Date().toUTCString().replace(" GMT", " +0000");
  const message = `${headers}${[
    `Date: ${date}`,
    `Message-ID: ${mail.messageId}`,
    `Subject: ${subjectWords(mail.subject)}`,
    "MIME-Version: 1.0",
    encodedBody(mail),
    "",
  ].join(CRLF)}`;
  return base64(encoder.encode(message))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/u, "");
}

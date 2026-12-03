import { isCalendarDate } from "../notes";

export type CalendarDateKind = "due" | "follow-up";

type Snapshot = {
  readonly uid: string;
  readonly day: string;
  readonly summary: string;
  readonly stamp: Date;
};

const unsafeTitle = /[\p{Cc}\p{Surrogate}\u2028\u2029\uFEFF]/u;
const encoder = new TextEncoder();
const lineBreak = "\r\n";

export const validCalendarTitleAddition = (value: string): boolean =>
  !unsafeTitle.test(value) && [...value.trim()].length <= 160;

const textEscapes: Readonly<Record<string, string>> = {
  "\\": "\\\\",
  ",": "\\,",
  ";": "\\;",
  "\r\n": "\\n",
  "\r": "\\n",
  "\n": "\\n",
};

const escapeText = (value: string) =>
  value.replace(
    /\r\n|[\\,;\p{Cc}\p{Surrogate}\u2028\u2029\uFEFF]/gu,
    (character) => textEscapes[character] ?? "\uFFFD",
  );

/** Continuation spaces count toward the UTF-8 byte limit. */
const foldLine = (line: string) => {
  let bytes = 0;
  let folded = "";
  for (const character of line) {
    const width = encoder.encode(character).length;
    if (bytes + width > 75) {
      folded += `${lineBreak} `;
      bytes = 1;
    }
    folded += character;
    bytes += width;
  }
  return folded;
};

const formatStamp = (stamp: Date) => {
  const iso = stamp.toISOString();
  if (iso.length !== 24) throw new RangeError("Invalid calendar timestamp.");
  return `${iso.slice(0, 19).replaceAll(/[-:]/gu, "")}Z`;
};

/** An all-day VEVENT without DTEND lasts one day (RFC 5545 §3.6.1). */
export const renderCalendarSnapshot = ({ uid, day, summary, stamp }: Snapshot): Uint8Array => {
  if (!isCalendarDate(day)) throw new RangeError("Invalid calendar date.");
  return encoder.encode(
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//WEG Manager//Calendar Snapshot//EN",
      "BEGIN:VEVENT",
      foldLine(`UID:${escapeText(uid)}`),
      `DTSTAMP:${formatStamp(stamp)}`,
      `DTSTART;VALUE=DATE:${day.replaceAll("-", "")}`,
      foldLine(`SUMMARY:${escapeText(summary)}`),
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join(lineBreak),
  );
};

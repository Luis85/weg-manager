import { describe, expect, it } from "vitest";
import {
  renderCalendarSnapshot,
  validCalendarTitleAddition,
} from "../../../../src/domain/calendar";

const codec = new TextDecoder();
const event = {
  uid: "example@weg-manager.local",
  day: "2028-02-29",
  summary: "Fälligkeit · Vorgang 005",
  stamp: new Date("2026-12-03T08:03:02.321+01:00"),
};
const render = (snapshot: typeof event) => codec.decode(renderCalendarSnapshot(snapshot));
const unfolded = (body: string) => body.replaceAll("\r\n ", "");

describe("calendar snapshot", () => {
  it("writes just the confirmed all-day event with a UTC timestamp and CRLF", () => {
    expect(render(event).split("\r\n")).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//WEG Manager//Calendar Snapshot//EN",
      "BEGIN:VEVENT",
      "UID:example@weg-manager.local",
      "DTSTAMP:20261203T070302Z",
      "DTSTART;VALUE=DATE:20280229",
      "SUMMARY:Fälligkeit · Vorgang 005",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ]);
  });

  it("keeps the supplied identifier after changing the title and day", () => {
    const updated = render({ ...event, day: "2028-03-01", summary: "Neue Wiedervorlage" });
    expect(updated).toContain("UID:example@weg-manager.local\r\n");
    expect(updated).toContain("DTSTART;VALUE=DATE:20280301\r\n");
    expect(updated).toContain("SUMMARY:Neue Wiedervorlage\r\n");
  });

  it("escapes punctuation and cannot turn line breaks into properties", () => {
    const body = unfolded(
      render({
        ...event,
        uid: "identifier\r\nATTENDEE:ignored",
        summary: "A, B; \\ C\r\nATTACH:ignored\nEND:VEVENT\u0000",
      }),
    );
    expect(body).toContain("UID:identifier\\nATTENDEE:ignored\r\n");
    expect(body).toContain("SUMMARY:A\\, B\\; \\\\ C\\nATTACH:ignored\\nEND:VEVENT\uFFFD\r\n");
    expect(body.split("\r\n").filter((line) => line === "END:VEVENT")).toHaveLength(1);
    expect(body).not.toMatch(/^(?:ATTACH|ATTENDEE):/m);
  });

  it("folds physical lines by UTF-8 bytes without breaking a code point", () => {
    const summary = `${"a".repeat(66)}💡${"Straße 東".repeat(13)}`;
    const body = render({ ...event, summary });
    const lines = body.split("\r\n");
    const encoder = new TextEncoder();
    expect(lines.every((line) => encoder.encode(line).length <= 75)).toBe(true);
    expect(lines.find((line) => line.startsWith(" "))).toMatch(/^ 💡/u);
    expect(unfolded(body)).toContain(`SUMMARY:${summary}\r\n`);
  });

  it("refuses an impossible date before interpolating the date field", () => {
    expect(() => render({ ...event, day: "2027-02-29" })).toThrow(RangeError);
    expect(() => render({ ...event, day: "2028-02-29\r\nATTACH:ignored" })).toThrow(RangeError);
  });

  it("refuses an extended-year timestamp without a four-digit year", () => {
    expect(() => render({ ...event, stamp: new Date("+010000-01-01T00:00:00Z") })).toThrow(
      RangeError,
    );
  });
});

describe("calendar title addition", () => {
  it("permits an empty addition and counts trimmed Unicode code points", () => {
    expect(validCalendarTitleAddition("")).toBe(true);
    expect(validCalendarTitleAddition("   ")).toBe(true);
    expect(validCalendarTitleAddition(`  ${"💡".repeat(160)}  `)).toBe(true);
    expect(validCalendarTitleAddition("💡".repeat(161))).toBe(false);
  });

  it.each(["\n", "\r", "\t", "\u0000", "\u0085", "\u2028", "\u2029", "\uFEFF", "\uD800"])(
    "rejects a control character or invalid text %j before trimming",
    (character) => {
      expect(validCalendarTitleAddition(`Titel${character}mit Zusatz`)).toBe(false);
      expect(validCalendarTitleAddition(character)).toBe(false);
    },
  );
});

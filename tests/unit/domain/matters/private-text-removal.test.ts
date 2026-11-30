import { describe, expect, it } from "vitest";
import { parseHistory } from "../../../../src/domain/matters";
import { manualHistoryText, removeManualHistoryText } from "../../../../src/domain/matters/history";
import {
  removeTextSelection,
  selectionText,
} from "../../../../src/domain/matters/private-text-removal";

const ENTRY =
  "- 2026-11-30 Absender 📝 privat und Termin [actor:: board] [kind:: note] [recorded:: 2026-11-30] [id:: b0000001]  ";
const BODY = `Vorher\r\n\r\n## Verlauf\r\n\r\n${ENTRY}\r\n\r\n## Sonstiges\r\n${ENTRY}\r\n`;
const ID = "b0000001";

describe("selected private text", () => {
  it("maps the browser's UTF-16 selection back to CRLF and CR without rewriting unaffected bytes", () => {
    const raw = "Kopf\r\nprivat 📝\rEnde\r\n";
    expect(selectionText(raw)).toBe("Kopf\nprivat 📝\nEnde\n");
    expect(removeTextSelection(raw, { start: 5, end: 15 })).toBe("Kopf\r\nEnde\r\n");
  });

  it("refuses empty, reversed, out-of-range, fractional and split surrogate selections", () => {
    const raw = "a📝b";
    for (const selection of [
      { start: 0, end: 0 },
      { start: 3, end: 1 },
      { start: -1, end: 1 },
      { start: 0, end: 5 },
      { start: 0.5, end: 3 },
      { start: 1, end: 3.5 },
      { start: 0, end: 2 },
      { start: 2, end: 4 },
    ]) {
      expect(removeTextSelection(raw, selection)).toBeUndefined();
    }
    expect(removeTextSelection(raw, { start: 0, end: 4 })).toBe("");
  });

  it("cuts one manual history entry's text without touching metadata, other sections or line endings", () => {
    const shown = manualHistoryText(BODY, ID);
    expect(shown).toBe("Absender 📝 privat und Termin");
    if (shown === undefined) throw new Error("Expected the manual entry.");
    const start = shown.indexOf("📝");
    const end = shown.indexOf("und");
    const edited = removeManualHistoryText(BODY, ID, { start, end });
    expect(edited).toBe(BODY.replace("📝 privat ", ""));
    const fullyRemoved = removeManualHistoryText(BODY, ID, { start: 0, end: shown.length });
    expect(parseHistory(fullyRemoved ?? "")).toEqual([
      {
        kind: "entry",
        entry: {
          id: ID,
          text: "",
          kind: "note",
          actor: "board",
          occurred_on: "2026-11-30",
          recorded_on: "2026-11-30",
        },
      },
    ]);
  });

  it("refuses generated entries and duplicate ids within the addressed section", () => {
    expect(
      manualHistoryText(BODY.replace("kind:: note", "kind:: status_change"), ID),
    ).toBeUndefined();
    expect(manualHistoryText(BODY.replace(ENTRY, `${ENTRY}\r\n${ENTRY}`), ID)).toBeUndefined();
    expect(removeManualHistoryText(BODY, "missing", { start: 0, end: 2 })).toBeUndefined();
    expect(manualHistoryText(BODY.replace("## Verlauf", "## Sonstiges"), ID)).toBeUndefined();
  });

  it("refuses a removal that turns previously literal text into an inline metadata field", () => {
    const raw = `## Verlauf\n${ENTRY.replace("Absender 📝 privat und Termin", "Termin [actor:: privat] AUS")}`;
    const shown = manualHistoryText(raw, ID);
    expect(shown).toBe("Termin [actor:: privat] AUS");
    const start = shown?.indexOf(" AUS") ?? 0;
    expect(removeManualHistoryText(raw, ID, { start, end: start + 4 })).toBeUndefined();
  });
});

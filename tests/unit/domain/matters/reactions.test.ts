import { describe, expect, it } from "vitest";
import {
  MANUAL_ENTRY_KINDS,
  appendEntry,
  parseHistory,
  validateReaction,
  type HistoryEntry,
} from "../../../../src/domain/matters";

const day = "2026-11-30";
const source = "source-00000000-0000-4000-8000-000000000001";
const base = {
  kind: "reply",
  text: "Wir kümmern uns.",
  occurredOn: "",
  sourceId: "",
  sourceOrigin: "Telefonnotiz",
  dueOn: "",
  remaining: "",
  confirmed: false,
};

describe("classifying an incoming reaction (PBI-23)", () => {
  it("offers only requests and notes in the unstructured history form", () => {
    expect(MANUAL_ENTRY_KINDS).toEqual(["request", "note"]);
  });

  it("allows an undated reply and requires exactly one available form of proof", () => {
    expect(validateReaction(base, day)).toEqual([]);
    expect(validateReaction({ ...base, sourceOrigin: "" }, day)).toContainEqual({
      key: "sourceOrigin",
      code: "source.required",
    });
    expect(validateReaction({ ...base, sourceId: source }, day)).toContainEqual({
      key: "sourceOrigin",
      code: "source.exclusive",
    });
    expect(
      validateReaction({ ...base, sourceId: "not-a-source", sourceOrigin: "" }, day),
    ).toContainEqual({
      key: "sourceId",
      code: "source.invalid",
    });
  });

  it("requires a genuine confirmed due date, a partial remainder or a confirmed dated fulfilment", () => {
    expect(validateReaction({ ...base, kind: "new_date" }, day)).toEqual([
      { key: "dueOn", code: "due-on.required" },
      { key: "confirmed", code: "confirmation.required" },
    ]);
    expect(
      validateReaction({ ...base, kind: "new_date", dueOn: "2026-12-10", confirmed: true }, day),
    ).toEqual([]);
    expect(validateReaction({ ...base, kind: "partial" }, day)).toContainEqual({
      key: "remaining",
      code: "remaining.required",
    });
    expect(validateReaction({ ...base, kind: "fulfilment" }, day)).toContainEqual({
      key: "occurredOn",
      code: "occurred-on.required",
    });
    expect(
      validateReaction(
        { ...base, kind: "fulfilment", occurredOn: "2026-12-01", confirmed: true },
        day,
      ),
    ).toContainEqual({
      key: "occurredOn",
      code: "occurred-on.future",
    });
  });

  it("round-trips new structured proof fields and preserves a legacy entry", () => {
    const legacy =
      "## Verlauf\n\n- ? Alter Eintrag [kind:: note] [actor:: board] [source:: Postfach] [recorded:: 2026-11-20] [id:: alter]\n";
    const entry: HistoryEntry = {
      id: "neu",
      occurred_on: day,
      kind: "fulfilment",
      actor: "board",
      text: "Abnahme belegt",
      recorded_on: day,
      source_id: source,
      due_on: "2026-12-10",
      remaining: "Rest prüfen",
      expected_outcome: "Anlage [Abschnitt 2] & Nachweis &#91; übernommen",
    };
    const written = appendEntry(legacy, entry, "\n");
    expect(written).toContain(legacy);
    const history = parseHistory(written);
    expect(history[0]).toMatchObject({ kind: "entry", entry: { id: "alter", source: "Postfach" } });
    expect(history[1]).toEqual({ kind: "entry", entry });
  });
});

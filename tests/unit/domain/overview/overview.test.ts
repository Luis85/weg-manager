import { describe, expect, it } from "vitest";
import { effectiveMatterUrgency, validateMatterUrgency } from "../../../../src/domain/matters";
import { overviewWindow } from "../../../../src/domain/overview";

describe("overview dates and manual urgency (PBI-24)", () => {
  it("uses the last seven calendar days and the configured weekday including today", () => {
    expect(overviewWindow("2026-11-30", "monday")).toEqual({
      today: "2026-11-30",
      activitySince: "2026-11-24",
      nextWeek: "2026-11-30",
    });
    expect(overviewWindow("2026-12-01", "monday")).toEqual({
      today: "2026-12-01",
      activitySince: "2026-11-25",
      nextWeek: "2026-12-07",
    });
  });

  it("requires a recognized reason for urgency and a note for exceptional urgency or deferral", () => {
    expect(validateMatterUrgency({ urgency: "urgent", reason: "signature", note: "" })).toEqual([]);
    expect(validateMatterUrgency({ urgency: "urgent", reason: "other", note: " " })).toContainEqual(
      {
        key: "note",
        code: "note.required",
      },
    );
    expect(
      validateMatterUrgency({ urgency: "deferred", reason: "", note: "Rücksprache erfolgt" }),
    ).toEqual([]);
    expect(validateMatterUrgency({ urgency: "deferred", reason: "", note: "" })).toContainEqual({
      key: "note",
      code: "note.required",
    });
    expect(
      validateMatterUrgency({ urgency: "urgent", reason: "invented", note: "" }),
    ).toContainEqual({
      key: "reason",
      code: "reason.invalid",
    });
    expect(validateMatterUrgency({ urgency: "", reason: "", note: "" })).toEqual([]);
  });

  it("regards an externally authored deferral as effective only when it has a reason", () => {
    expect(effectiveMatterUrgency({ urgency: "deferred" })).toBeUndefined();
    expect(effectiveMatterUrgency({ urgency: "deferred", urgency_note: "Rücksprache" })).toBe(
      "deferred",
    );
    expect(effectiveMatterUrgency({ urgency: "urgent", urgency_reason: "other" })).toBeUndefined();
    expect(effectiveMatterUrgency({ urgency: "urgent", urgency_reason: "cost" })).toBe("urgent");
  });
});

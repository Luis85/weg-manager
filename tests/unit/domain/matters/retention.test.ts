import { describe, expect, it } from "vitest";
import {
  parseRetentionHistory,
  validRetentionEntryId,
  validateRetentionDecision,
} from "../../../../src/domain/matters";

const event = {
  target: "history-text",
  entry_id: "abcd1234",
  decision: "remove",
  reason: "unnecessary",
  at: "2026-11-30T12:00:00.000Z",
};

describe("retention decisions (PBI-27)", () => {
  it("requires a supported choice, a reason category and explicit confirmation", () => {
    const input = { decision: "remove", reason: "unnecessary", confirmed: true };
    expect(validateRetentionDecision(input)).toBeUndefined();
    expect(validateRetentionDecision({ ...input, decision: "retain" })).toBeUndefined();
    expect(validateRetentionDecision({ ...input, decision: "" })).toBe("decision");
    expect(validateRetentionDecision({ ...input, reason: "private passage" })).toBe("reason");
    expect(validateRetentionDecision({ ...input, confirmed: false })).toBe("confirmation");
  });

  it("reads only path-free decisions that name an entry ID for a history target", () => {
    const original = { ...event, target: "original", entry_id: undefined, decision: "retain" };
    expect(parseRetentionHistory(undefined)).toEqual([]);
    expect(parseRetentionHistory([JSON.stringify(event), JSON.stringify(original)])).toEqual([
      event,
      { target: "original", decision: "retain", reason: "unnecessary", at: event.at },
    ]);
    expect(parseRetentionHistory({})).toBeUndefined();
    expect(parseRetentionHistory(["{"])).toBeUndefined();
    expect(
      parseRetentionHistory([JSON.stringify({ ...event, target: "original" })]),
    ).toBeUndefined();
    expect(
      parseRetentionHistory([JSON.stringify({ ...event, entry_id: undefined })]),
    ).toBeUndefined();
    expect(
      parseRetentionHistory([JSON.stringify({ ...event, private_text: "private" })]),
    ).toBeUndefined();
  });

  it("rejects raw objects and manual entry identifiers that could contain private prose", () => {
    expect(parseRetentionHistory([event])).toBeUndefined();
    expect(validRetentionEntryId("ABCDEF12")).toBe(true);
    expect(validRetentionEntryId("textabcd1234")).toBe(false);
    expect(validRetentionEntryId("abcd12345")).toBe(false);
    expect(validRetentionEntryId("abcdefgh")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { escalationDecisionType, validateEscalationPause } from "../../../../src/domain/outbox";

describe("local escalation decisions (PBI-22)", () => {
  it("requires a reason and a future calendar day for a pause", () => {
    const today = "2026-11-23";
    expect(validateEscalationPause({ reason: " ", resumeOn: "2026-02-30" }, today)).toEqual([
      { key: "reason", code: "reason.required" },
      { key: "resumeOn", code: "resume.invalid" },
    ]);
    expect(validateEscalationPause({ reason: "Nachprüfung", resumeOn: today }, today)).toEqual([
      { key: "resumeOn", code: "resume.not-future" },
    ]);
    expect(
      validateEscalationPause({ reason: "Nachprüfung", resumeOn: "2026-11-26" }, today),
    ).toEqual([]);
    expect(escalationDecisionType.type).toBe("escalation-decision");
  });
});

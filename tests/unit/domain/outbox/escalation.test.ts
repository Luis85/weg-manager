import { describe, expect, it } from "vitest";
import { assessEscalation, validateEscalationAssignment } from "../../../../src/domain/outbox";

const sentOn = "2026-11-16";
const asked = { sentOn, assignment: { stage: "ask_for_date" as const } };

describe("a reasoned escalation assessment (PBI-21)", () => {
  it("proposes an initial date request only after an explicit source check", () => {
    const evidence = { today: "2026-11-23" };
    expect(assessEscalation(evidence, false)).toEqual({ kind: "review" });
    expect(assessEscalation(evidence, true)).toEqual({ kind: "suggest", stage: "ask_for_date" });
    expect(assessEscalation({ ...evidence, promiseDueOn: "2026-11-23" }, true)).toEqual({
      kind: "wait",
      anchor: "promise",
      until: "2026-11-23",
    });
  });

  it("honors the communicated deadline through the end of its day across a week change", () => {
    const receipt = {
      sentOn,
      assignment: { stage: "ask_for_date" as const, responseDueOn: "2026-11-30" },
    };
    for (const today of ["2026-11-23", "2026-11-30"]) {
      expect(assessEscalation({ today, receipt }, true)).toEqual({
        kind: "wait",
        anchor: "reply",
        until: "2026-11-30",
      });
    }
    const after = { today: "2026-12-01", receipt };
    expect(assessEscalation(after, false)).toEqual({ kind: "review" });
    expect(assessEscalation(after, true)).toEqual({
      kind: "suggest",
      stage: "request_reply",
      suggestedResponseDueOn: "2026-12-15",
    });
  });

  it("waits seven days after a dated request without a deadline, and clarifies later stages without one", () => {
    expect(assessEscalation({ today: "2026-11-22", receipt: asked }, true)).toEqual({
      kind: "wait",
      anchor: "seven-days",
      until: "2026-11-23",
    });
    expect(assessEscalation({ today: "2026-11-23", receipt: asked }, true)).toMatchObject({
      kind: "suggest",
      stage: "request_reply",
    });
    expect(
      assessEscalation(
        {
          today: "2026-11-23",
          receipt: { sentOn, assignment: { stage: "request_reply" } },
        },
        true,
      ),
    ).toEqual({ kind: "clarify", reason: "reply-date" });
    expect(assessEscalation({ today: "2026-11-23", receipt: { sentOn } }, true)).toEqual({
      kind: "clarify",
      reason: "unassigned-receipt",
    });
  });

  it("suggests the ten-day work default and stops at internal reporting", () => {
    const today = "2026-11-23";
    expect(
      assessEscalation(
        {
          today,
          receipt: { sentOn, assignment: { stage: "request_reply", responseDueOn: "2026-11-22" } },
        },
        true,
      ),
    ).toEqual({
      kind: "suggest",
      stage: "formal_follow_up",
      suggestedResponseDueOn: "2026-12-03",
    });
    expect(
      assessEscalation(
        {
          today,
          receipt: {
            sentOn,
            assignment: { stage: "formal_follow_up", responseDueOn: "2026-11-22" },
          },
        },
        true,
      ),
    ).toEqual({ kind: "suggest", stage: "report" });
  });

  it("does not resolve ambiguous evidence by advancing a stage", () => {
    expect(assessEscalation({ today: "2026-11-23", ambiguity: "ambiguous-receipt" }, true)).toEqual(
      {
        kind: "clarify",
        reason: "ambiguous-receipt",
      },
    );
    expect(
      assessEscalation({ today: "2026-11-23", ambiguity: "ambiguous-assignment" }, true),
    ).toEqual({
      kind: "clarify",
      reason: "ambiguous-assignment",
    });
  });

  it("rejects assignment of a reporting step or an impossible actual reply date", () => {
    expect(
      validateEscalationAssignment({ stage: "report", responseDueOn: "2026-02-30" }, sentOn),
    ).toEqual([
      { key: "stage", code: "stage.invalid" },
      { key: "responseDueOn", code: "response-date.invalid" },
    ]);
    expect(
      validateEscalationAssignment({ stage: "ask_for_date", responseDueOn: "2026-11-15" }, sentOn),
    ).toEqual([{ key: "responseDueOn", code: "response-date.before-dispatch" }]);
    expect(
      validateEscalationAssignment({ stage: "request_reply", responseDueOn: "" }, sentOn),
    ).toEqual([]);
    expect(
      validateEscalationAssignment({ stage: "request_reply", responseDueOn: sentOn }, sentOn),
    ).toEqual([]);
  });
  it("only allows exclusion of an ordinary receipt without a reply deadline", () => {
    expect(
      validateEscalationAssignment({ stage: "not_escalation", responseDueOn: "" }, sentOn),
    ).toEqual([]);
    expect(
      validateEscalationAssignment(
        { stage: "not_escalation", responseDueOn: "2026-11-22" },
        sentOn,
      ),
    ).toEqual([{ key: "responseDueOn", code: "response-date.not-applicable" }]);
  });
});

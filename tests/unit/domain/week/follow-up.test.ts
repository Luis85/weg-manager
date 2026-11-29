import { describe, expect, it } from "vitest";
import {
  canReceiveDecisionDraft,
  followUpState,
  validateFollowUpMessage,
} from "../../../../src/domain/week";

const COMMUNITY = "community-00000000-0000-4000-8000-000000000001";
const OTHER = "community-00000000-0000-4000-8000-000000000002";
const CONTACT = "contact-00000000-0000-4000-8000-000000000001";
const CONFIRMATION = "2026-11-29T13:15:00.000Z";

const origin = {
  community_id: COMMUNITY,
  decision_card_id: "decision-card-00000000-0000-4000-8000-000000000001",
  decision_choice: "option_2",
  decision_confirmed_at: CONFIRMATION,
  decision_revision: 1,
};
const decision = {
  community_id: COMMUNITY,
  status: "decided",
  confirmation_revision: 1,
} as const;
const confirmed = {
  ...decision,
  choice: "option_2",
  decided_at: CONFIRMATION,
} as const;

describe("decision follow-up", () => {
  it("requires a matching community role, even for contacts with several roles", () => {
    const contact = { roles: [`${OTHER}:manager`, `${COMMUNITY}:board`] };
    expect(canReceiveDecisionDraft(contact, COMMUNITY)).toBe(true);
    expect(canReceiveDecisionDraft(contact, undefined)).toBe(false);
    expect(canReceiveDecisionDraft({}, COMMUNITY)).toBe(false);
  });

  it("requires an explicit contact and message text", () => {
    expect(validateFollowUpMessage(COMMUNITY, " \n ")).toEqual({
      recipientId: "recipient",
      body: "message",
    });
    expect(validateFollowUpMessage(CONTACT, "Bitte prüfe das Angebot.")).toEqual({});
  });

  it("keeps standalone tasks separate and flags incomplete origins for review", () => {
    expect(followUpState({}, confirmed)).toBeUndefined();
    expect(followUpState(origin, undefined)).toBe("needs-review");
    expect(followUpState(origin, { ...decision, decided_at: CONFIRMATION })).toBe("needs-review");
    expect(followUpState(origin, { ...decision, choice: "option_2" })).toBe("needs-review");
    expect(followUpState(origin, confirmed)).toBe("current");
    expect(followUpState(origin, { ...confirmed, confirmation_revision: 2 })).toBe("superseded");
  });
});

import { describe, expect, it } from "vitest";
import { formInput, newNoteText } from "../../../../src/domain/notes";
import {
  DECISION_OPTION_SLOTS,
  decisionCardType,
  decisionCardValues,
  decisionOptionFields,
  validateDecisionCard,
  validateDecisionChoice,
  validateReviewOn,
  type DecisionCardInput,
} from "../../../../src/domain/week";

const COMMUNITY = "community-00000000-0000-4000-8000-000000000001";
const MATTER = "matter-00000000-0000-4000-8000-000000000002";
const SOURCE = "source-00000000-0000-4000-8000-000000000003";
const PROTOCOL = "source-00000000-0000-4000-8000-000000000004";
const CARD = "decision-card-00000000-0000-4000-8000-000000000005";

const input = (values: Partial<DecisionCardInput> = {}) =>
  formInput(decisionCardType, {
    community_id: COMMUNITY,
    matter_ids: [MATTER],
    title: "Neue Angebote einholen?",
    status: "open",
    ...values,
  });

describe("the decision card note type (DV-07)", () => {
  it("decodes separate evidence for the context, recommendation, and existing resolution", () => {
    const frontmatter = {
      schema: "weg-manager.decision-card/v1",
      id: CARD,
      community_id: COMMUNITY,
      matter_ids: [MATTER],
      title: "Neue Angebote einholen?",
      context: "Die Leistung ist noch offen.",
      context_source_ids: [SOURCE],
      option_1_label: "Vergleichsangebot einholen",
      option_1_consequences: "Es gibt eine Vergleichsgrundlage.",
      recommendation: "option_1",
      recommendation_source_ids: [PROTOCOL],
      resolution_draft: "Der Beirat schlägt vor …",
      resolution_source_id: PROTOCOL,
      status: "open",
    };
    expect([decisionCardType.type, decisionCardType.version, decisionCardType.folder]).toEqual([
      "decision-card",
      1,
      "Entscheidungskarten",
    ]);
    expect(
      decisionCardType.decode({
        path: "WEG Manager/Entscheidungskarten/Neue Angebote einholen.md",
        frontmatter,
      }),
    ).toMatchObject({
      kind: "editable",
      issues: [],
      values: {
        community_id: COMMUNITY,
        matter_ids: [MATTER],
        context_source_ids: [SOURCE],
        recommendation_source_ids: [PROTOCOL],
        resolution_source_id: PROTOCOL,
      },
    });
  });

  it("checks typed references and accepts only known status and option identifiers", () => {
    expect(
      decisionCardType.check({
        ...decisionCardValues(input()),
        community_id: MATTER,
        context_source_ids: [COMMUNITY],
        recommendation: "option_5",
        resolution_source_id: COMMUNITY,
        status: "submitted",
      }),
    ).toEqual([
      { key: "community_id", code: "field.reference" },
      { key: "context_source_ids", code: "field.references" },
      { key: "recommendation", code: "recommendation.unknown" },
      { key: "resolution_source_id", code: "field.reference" },
      { key: "status", code: "status.unknown" },
    ]);
  });

  it("writes a multiline draft as an escaped flat YAML property", () => {
    const draft = decisionCardValues(input({ draft: "  Erste Zeile\nZweite Zeile  " })).draft;
    expect(draft).toBe("Erste Zeile\nZweite Zeile");
    expect(newNoteText({ draft }, "")).toContain('draft: "Erste Zeile\\nZweite Zeile"');
  });
});

describe("the decision card rules (PBI-15)", () => {
  it("allows an unprepared draft and one genuine option in any slot", () => {
    expect(validateDecisionCard(input())).toEqual([]);
    expect(
      validateDecisionCard(
        input({
          option_4_label: "Prüfung abwarten",
          option_4_consequences: "Das Angebot bleibt bis dahin offen.",
          recommendation: "option_4",
        }),
      ),
    ).toEqual([]);
    expect(DECISION_OPTION_SLOTS.map(({ id }) => id)).toEqual([
      "option_1",
      "option_2",
      "option_3",
      "option_4",
    ]);
  });

  it("requires a label and consequences for each option that contains text", () => {
    expect(
      validateDecisionCard(
        input({
          option_1_detail: "Hilfsangebot vorbereiten",
          option_2_label: "Vergleichsangebot einholen",
          option_3_consequences: "Neu bewerten",
        }),
      ),
    ).toEqual([
      { key: "option_1_label", code: "option.label-required" },
      { key: "option_1_consequences", code: "option.consequences-required" },
      { key: "option_2_consequences", code: "option.consequences-required" },
      { key: "option_3_label", code: "option.label-required" },
    ]);
  });

  it("refuses a recommendation whose option is blank or lacks consequences", () => {
    expect(
      validateDecisionCard(input({ recommendation: "option_3", option_3_label: "Entwurf" })),
    ).toEqual([
      { key: "option_3_consequences", code: "option.consequences-required" },
      { key: "recommendation", code: "recommendation.option-missing" },
    ]);
    expect(validateDecisionCard(input({ recommendation: "option_4" }))).toEqual([
      { key: "recommendation", code: "recommendation.option-missing" },
    ]);
  });

  it("refuses a saved card without its question or matter", () => {
    expect(validateDecisionCard(input({ title: " ", matter_ids: [] }))).toEqual([
      { key: "matter_ids", code: "field.missing" },
      { key: "title", code: "field.missing" },
    ]);
  });
});

describe("decision confirmation and review (PBI-16)", () => {
  it("requires an explicitly chosen complete option, even with a recommendation", () => {
    const card = input({
      option_1_label: "Vergleichsangebot einholen",
      option_1_consequences: "Eine Grundlage für den Vergleich.",
      option_2_label: "Folgen fehlen",
      option_3_label: " ",
      option_3_consequences: "Folgen ohne Text",
      recommendation: "option_1",
    });
    expect(validateDecisionChoice(card, " ")).toBe("choice.required");
    expect(validateDecisionChoice(card, "option_2")).toBe("choice.option-missing");
    expect(validateDecisionChoice(card, "option_3")).toBe("choice.option-missing");
    expect(validateDecisionChoice(card, "option_9")).toBe("choice.option-missing");
    expect(validateDecisionChoice(card, "option_1")).toBeUndefined();
    expect(decisionOptionFields("option_1")).toEqual([
      "option_1_label",
      "option_1_detail",
      "option_1_consequences",
    ]);
    expect(decisionOptionFields("option_9")).toEqual([]);
  });

  it("checks the UTC confirmation moment and accepts older drafts without action fields", () => {
    const draft = decisionCardValues(input());
    expect(decisionCardType.check(draft)).toEqual([]);
    expect(
      decisionCardType.check({
        ...draft,
        choice: "option_1",
        decided_at: "2026-11-29T23:08:57.123Z",
        review_on: "2026-12-01",
      }),
    ).toEqual([]);
    expect(
      decisionCardType.check({
        ...draft,
        choice: "option_5",
        decided_at: "2026-02-30T00:00:00Z",
        review_on: "2026-02-30",
      }),
    ).toEqual([
      { key: "choice", code: "choice.unknown" },
      { key: "decided_at", code: "decided-at.invalid" },
      { key: "review_on", code: "field.date" },
    ]);
  });

  it("requires a valid future local day for deferral", () => {
    const today = "2026-11-29";
    expect(validateReviewOn("", today)).toBe("review-on.invalid");
    expect(validateReviewOn("2027-02-29", today)).toBe("review-on.invalid");
    expect(validateReviewOn("2026-11-28", today)).toBe("review-on.past");
    expect(validateReviewOn(today, today)).toBe("review-on.past");
    expect(validateReviewOn("2026-11-30", today)).toBeUndefined();
  });
});

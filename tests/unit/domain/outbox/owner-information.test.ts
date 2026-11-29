import { describe, expect, it } from "vitest";
import {
  canReviewOwnerInformation,
  ownerInformationType,
  ownerInformationRevision,
  validateOwnerInformationInput,
} from "../../../../src/domain/outbox";

const EMPTY = {
  title: "",
  community_id: "",
  matter_ids: [],
  attachment_paths: [],
  facts: "",
  deadlines: "",
  actions: "",
  text_de: "",
  text_en: "",
};

describe("owner information (DV-10)", () => {
  it("saves no language proof or personal recipient as authored content", () => {
    expect(ownerInformationType.type).toBe("owner-information");
    expect(ownerInformationType.keys).not.toContain("recipient_id");
    expect(validateOwnerInformationInput(EMPTY)).toMatchObject([
      { key: "title", code: "field.missing" },
      { key: "community_id", code: "field.missing" },
    ]);
  });

  it("binds the authored revision to the stable note identity", () => {
    expect(ownerInformationRevision("first", EMPTY)).not.toBe(
      ownerInformationRevision("second", EMPTY),
    );
  });

  it("requires two authored translations and a meaningful common basis before review", () => {
    const languageTexts = { ...EMPTY, text_de: "Stand", text_en: "Progress" };
    expect(canReviewOwnerInformation(languageTexts)).toBe(false);
    expect(canReviewOwnerInformation({ ...languageTexts, deadlines: "15.12.2026" })).toBe(true);
    expect(canReviewOwnerInformation({ ...languageTexts, text_en: " ", facts: "Abnahme" })).toBe(
      false,
    );
  });
});

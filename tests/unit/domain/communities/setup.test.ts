import { describe, expect, it } from "vitest";
import { COMMUNITY_COLORS, setupCommunityProposal } from "../../../../src/domain/communities";

const kinds = [
  { kind: "WEG", unit_label: "Units" },
  { kind: "Underground parking", unit_label: "Parking spaces" },
];

describe("community setup proposals", () => {
  it("derives deterministic short codes from accented names and skips occupied suffixes", () => {
    const input = { name: "Äußere Straße", kind: "Underground Parking" };
    const proposed = setupCommunityProposal(
      input,
      [{ short_code: "as" }, { short_code: "AS2" }],
      kinds,
    );
    expect(proposed.short_code).toBe("AS3");
    expect(proposed.unit_label).toBe("Parking spaces");
  });

  it("uses the default unit label for a free kind and leaves an exhausted palette visible", () => {
    const input = { name: "北", kind: "Shared drive" };
    const proposed = setupCommunityProposal(
      input,
      COMMUNITY_COLORS.map((color) => ({ color })),
      kinds,
    );
    expect(proposed).toMatchObject({ short_code: "WEG", color: "", unit_label: "Units" });
  });
});

import { describe, expect, it } from "vitest";
import { validateHandover } from "../../../../src/domain/week";

const aw = "community-00000000-0000-4000-8000-000000000001";
const valid = { text: "Konkrete Arbeit", communityId: aw, matterId: "" };

describe("validating a weekly handover (PBI-25)", () => {
  it("accepts at most three focused items and requires a meaningful scoped item or context", () => {
    expect(
      validateHandover({ focuses: [valid, valid, valid], context: "", communityId: "" }),
    ).toEqual([]);
    expect(
      validateHandover({ focuses: [valid, valid, valid, valid], context: "", communityId: "" }),
    ).toMatchObject([{ key: "focuses", code: "focus.too-many" }]);
    expect(validateHandover({ focuses: [], context: " \n ", communityId: aw })).toContainEqual({
      key: "context",
      index: undefined,
      code: "handover.empty",
    });
    expect(
      validateHandover({ focuses: [], context: "Nur Kontext", communityId: "" }),
    ).toContainEqual({
      key: "communityId",
      index: undefined,
      code: "community.required",
    });
    expect(
      validateHandover({ focuses: [{ ...valid, communityId: "" }], context: "", communityId: "" }),
    ).toContainEqual({
      key: "focusCommunityId",
      index: 0,
      code: "focus.community.required",
    });
  });
});

import { describe, expect, it } from "vitest";
import { confirmedHandover, validateHandover } from "../../../../src/domain/week";

const aw = "community-00000000-0000-4000-8000-000000000001";
const valid = { text: "Konkrete Arbeit", communityId: aw, matterId: "" };
const tg = "community-00000000-0000-4000-8000-000000000002";
const other = "community-00000000-0000-4000-8000-000000000003";
const now = Date.parse("2026-12-01T01:00:00Z");
const contextOnly = {
  confirmed: true,
  flow: "week",
  confirmed_at: "2026-11-30T23:45:00Z",
  ended_on: "2026-12-01",
  community_ids: [aw, tg],
} as const;
const first = { focus_1: "Konkrete Arbeit", focus_1_community_id: aw };
const third = { focus_3: "Weitergabe vorbereiten", focus_3_community_id: tg };
const stored = { ...contextOnly, ...first, ...third };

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

  it("requires explicit confirmation with a coherent Berlin day and UTC instant", () => {
    expect(confirmedHandover(stored, now)).toMatchObject({
      endedOn: "2026-12-01",
      confirmedAt: "2026-11-30T23:45:00.000Z",
    });
    const { confirmed, flow, ...details } = stored;
    expect(confirmedHandover({ ...details, flow }, now)).toBeUndefined();
    expect(confirmedHandover({ ...details, confirmed }, now)).toBeUndefined();
    expect(confirmedHandover({ ...stored, ended_on: "2026-11-30" }, now)).toBeUndefined();
    expect(
      confirmedHandover({ ...stored, confirmed_at: "2026-12-01T02:00:00Z" }, now),
    ).toBeUndefined();
  });

  it("requires complete slots and exact community membership in stored confirmations", () => {
    const result = confirmedHandover(stored, now);
    expect(result?.focuses).toEqual([
      { text: "Konkrete Arbeit", communityId: aw },
      { text: "Weitergabe vorbereiten", communityId: tg },
    ]);
    expect(
      confirmedHandover({ ...contextOnly, ...third, focus_1_community_id: aw }, now),
    ).toBeUndefined();
    expect(
      confirmedHandover({ ...contextOnly, ...first, focus_3: third.focus_3 }, now),
    ).toBeUndefined();
    expect(confirmedHandover({ ...stored, community_ids: [aw, other] }, now)).toBeUndefined();
    expect(confirmedHandover({ ...stored, community_ids: [aw, aw] }, now)).toBeUndefined();
    expect(confirmedHandover({ ...contextOnly, community_ids: [aw] }, now)?.focuses).toEqual([]);
    expect(confirmedHandover(contextOnly, now)).toBeUndefined();
    expect(confirmedHandover({ ...contextOnly, community_ids: [] }, now)).toBeUndefined();
  });
});

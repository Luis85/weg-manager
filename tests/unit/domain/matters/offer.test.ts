import { describe, expect, it } from "vitest";
import {
  OFFER_PRICE_BASES,
  offerType,
  offerValues,
  validOfferPreferenceReason,
  validateOffer,
} from "../../../../src/domain/matters";

const ID = "offer-00000000-0000-4000-8000-000000000001";
const PREVIOUS = "offer-00000000-0000-4000-8000-000000000002";
const INPUT = {
  community_id: "community-00000000-0000-4000-8000-000000000001",
  matter_id: "matter-00000000-0000-4000-8000-000000000001",
  supplier_id: "contact-00000000-0000-4000-8000-000000000001",
  source_id: "source-00000000-0000-4000-8000-000000000001",
  version: " Fassung 2 ",
  scope_version: " Treppenhaus A ",
  amount_eur: " 1234,56 ",
  price_basis: "net",
  execution_on: "2026-12-20",
  valid_until: "2026-12-18",
  exclusions: " Anfahrt\nEntsorgung ",
  supersedes_id: PREVIOUS,
};

const decode = (frontmatter: Record<string, unknown>) =>
  offerType.decode({
    path: "WEG Manager/Angebote/Fassung 2.md",
    frontmatter: { ...offerValues(INPUT), schema: "weg-manager.offer/v1", id: ID, ...frontmatter },
  });

describe("offer revisions (PBI-38)", () => {
  it("keeps the offer and scope versions separate and links the previous revision", () => {
    expect([offerType.type, offerType.version, offerType.folder]).toEqual(["offer", 1, "Angebote"]);
    expect(OFFER_PRICE_BASES).toEqual(["net", "gross", "unknown"]);
    expect(validateOffer(INPUT)).toEqual([]);
    expect(decode({})).toMatchObject({
      kind: "editable",
      id: ID,
      issues: [],
      values: {
        version: "Fassung 2",
        scope_version: "Treppenhaus A",
        amount_eur: 1234.56,
        price_basis: "net",
        execution_on: INPUT.execution_on,
        valid_until: INPUT.valid_until,
        exclusions: "Anfahrt\nEntsorgung",
        supersedes_id: PREVIOUS,
      },
    });
  });

  it("distinguishes a missing amount from zero and leaves unknown terms unset", () => {
    const unknown = {
      ...INPUT,
      scope_version: "",
      amount_eur: " ",
      price_basis: "",
      execution_on: "",
      valid_until: "",
      exclusions: "",
      supersedes_id: "",
    };
    expect(validateOffer(unknown)).toEqual([]);
    expect(offerValues(unknown)).toMatchObject({
      scope_version: undefined,
      amount_eur: undefined,
      price_basis: undefined,
      execution_on: undefined,
      valid_until: undefined,
      exclusions: undefined,
      supersedes_id: undefined,
    });
    expect(offerValues({ ...unknown, amount_eur: "0", price_basis: "gross" })).toMatchObject({
      amount_eur: 0,
      price_basis: "gross",
    });
    expect(offerValues({ ...INPUT, amount_eur: "1.23" }).amount_eur).toBe(1.23);
  });

  it.each(["-1", "1.234", "1.234,56", "1e2", "Infinity", "€12", "90071992547409.99"])(
    "rejects the unrepresentable or ambiguous amount %s",
    (amount_eur) => {
      expect(validateOffer({ ...INPUT, amount_eur })).toEqual([
        { key: "amount_eur", code: "offer.amount" },
      ]);
    },
  );

  it("checks prices and references on notes written outside the plugin", () => {
    expect(
      decode({
        source_id: INPUT.supplier_id,
        scope_version: "zwei\nZeilen",
        price_basis: "not_known",
        amount_eur: 3.141,
        execution_on: "2026-02-30",
        supersedes_id: INPUT.matter_id,
      }),
    ).toMatchObject({
      issues: [
        { key: "source_id", code: "field.reference" },
        { key: "scope_version", code: "offer.scope-version" },
        { key: "amount_eur", code: "offer.amount" },
        { key: "price_basis", code: "offer.price-basis" },
        { key: "execution_on", code: "field.date" },
        { key: "supersedes_id", code: "field.reference" },
      ],
    });
    expect(validateOffer({ ...INPUT, source_id: "", version: " " })).toEqual([
      { key: "source_id", code: "field.missing" },
      { key: "version", code: "field.missing" },
    ]);
  });

  it("requires a nonblank reason within the documented limit for a preference", () => {
    expect(validOfferPreferenceReason("  ")).toBe(false);
    expect(
      validOfferPreferenceReason(" Ergibt den passenden Leistungsumfang.\nTermin passt. "),
    ).toBe(true);
    expect(validOfferPreferenceReason("X".repeat(2001))).toBe(false);
  });
});

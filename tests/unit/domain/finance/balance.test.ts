import { describe, expect, it } from "vitest";
import {
  assignmentEntry,
  bankTransactionType,
  bankTransactionValues,
  costPostingType,
  costPostingValues,
  documentedBalance,
  euroText,
  reviewedAssignment,
  validateBankTransaction,
  validateCostPosting,
  type BankTransactionInput,
  type CostPostingInput,
} from "../../../../src/domain/finance";

const uuid = "00000000-0000-4000-8000-000000000001";
const invoice = `cost-posting-${uuid}`;
const second = "cost-posting-00000000-0000-4000-8000-000000000002";
const community = `community-${uuid}`;
const proof = "a".repeat(64);
const confirmed = assignmentEntry(invoice, proof, "additional");

const posting: CostPostingInput = {
  paying_community_id: community,
  matter_id: `matter-${uuid}`,
  source_id: `source-${uuid}`,
  supplier_id: `contact-${uuid}`,
  invoice_number: "R-1",
  posted_on: "2026-12-01",
  version: "Original",
  invoice_kind: "final",
  amount_cents: "500",
  credited_cents: "100,00",
  payable_cents: "400.00",
  due_on: "",
  review_note: "",
  supersedes_id: "",
};

const transaction: BankTransactionInput = {
  community_id: community,
  cost_posting_ids: [invoice],
  amount_cents: "-150,00",
  payment_status: "reported_paid",
  value_date: "2026-12-02",
  receipt_state: "missing",
  source_id: "",
  payment_ref: "Z1",
  corrects_id: "",
  assignments: [confirmed],
};

const payment = {
  cost_posting_ids: [invoice],
  amount_cents: -15000,
  payment_status: "reported_paid" as const,
  value_date: "2026-12-02",
  assignments: [confirmed],
};

describe("documented balance (PBI-39)", () => {
  it("uses the stated payable and counts only additional, reported payments", () => {
    const included = assignmentEntry(invoice, proof, "included");
    const ignored = [
      { ...payment, payment_status: "prepared" as const },
      { ...payment, payment_status: "reported_initiated" as const },
      { ...payment, payment_status: "cancelled" as const, assignments: [] },
      { ...payment, amount_cents: -10000, assignments: [included] },
    ];
    expect(documentedBalance(40000, invoice, proof, ignored)).toEqual({
      state: "open",
      cents: 40000,
    });
    expect(documentedBalance(40000, invoice, proof, [...ignored, payment])).toEqual({
      state: "open",
      cents: 25000,
    });
    expect(documentedBalance(15000, invoice, proof, [payment])).toEqual({
      state: "settled",
      cents: 0,
    });
    expect(documentedBalance(12000, invoice, proof, [payment])).toEqual({
      state: "overpaid",
      cents: -3000,
    });
    expect(documentedBalance(0, invoice, proof, [])).toEqual({ state: "settled", cents: 0 });
    expect(documentedBalance(undefined, invoice, proof, [payment])).toEqual({ state: "unclear" });
  });

  it("keeps all affected invoices unclear for collective, stale and uncertain assignments", () => {
    const collective = { ...payment, cost_posting_ids: [invoice, second] };
    for (const id of [invoice, second]) {
      expect(documentedBalance(40000, id, proof, [collective])).toEqual({ state: "unclear" });
    }
    for (const assignments of [
      [],
      [assignmentEntry(invoice, proof, "unclear")],
      [assignmentEntry(invoice, "b".repeat(64), "additional")],
    ]) {
      expect(documentedBalance(40000, invoice, proof, [{ ...payment, assignments }])).toEqual({
        state: "unclear",
      });
    }
    expect(documentedBalance(40000, second, proof, [payment])).toEqual({ state: "unclear" });
    const revised = assignmentEntry(second, proof, "additional");
    expect(
      documentedBalance(40000, second, proof, [{ ...payment, assignments: [confirmed, revised] }]),
    ).toEqual({ state: "open", cents: 25000 });
    expect(
      reviewedAssignment([confirmed, assignmentEntry(invoice, proof, "included")], invoice, proof),
    ).toBe("included");
    expect(
      reviewedAssignment(
        [confirmed, assignmentEntry(invoice, "b".repeat(64), "included")],
        invoice,
        proof,
      ),
    ).toBeUndefined();
  });

  it("shows uncertainty for an unsupported inflow or an invalid amount, date or result", () => {
    for (const movement of [
      { ...payment, amount_cents: 15000 },
      { ...payment, amount_cents: undefined },
      { ...payment, amount_cents: 0 },
      { ...payment, value_date: "2026-02-31" },
      { ...payment, cost_posting_ids: [] },
    ])
      expect(documentedBalance(40000, invoice, proof, [movement])).toEqual({ state: "unclear" });
    const maximum = { ...payment, amount_cents: -Number.MAX_SAFE_INTEGER };
    expect(documentedBalance(0, invoice, proof, [maximum, payment])).toEqual({ state: "unclear" });
  });
});

describe("local finance records", () => {
  it("displays and reopens exact EUR amounts through the full safe cent range", () => {
    expect(euroText(Number.MAX_SAFE_INTEGER)).toBe("90071992547409.91");
    expect(euroText(-1)).toBe("-0.01");
    expect(euroText(0)).toBe("0.00");
    expect(euroText(15000)).toBe("150.00");
    expect(bankTransactionValues({ ...transaction, amount_cents: "+12.34" }).amount_cents).toBe(
      1234,
    );
  });
  it("records explicit EUR as integer cents and preserves unset values", () => {
    expect(costPostingType.type).toBe("cost-posting");
    expect(bankTransactionType.type).toBe("bank-transaction");
    expect(validateCostPosting(posting)).toEqual([]);
    expect(costPostingValues(posting)).toMatchObject({
      amount_cents: 50000,
      credited_cents: 10000,
      payable_cents: 40000,
    });
    expect(costPostingValues({ ...posting, payable_cents: "" }).payable_cents).toBeUndefined();
    expect(costPostingValues({ ...posting, payable_cents: "0" }).payable_cents).toBe(0);
    expect(costPostingValues({ ...posting, amount_cents: "1.01" }).amount_cents).toBe(101);
    expect(costPostingValues({ ...posting, amount_cents: "90071992547409.91" }).amount_cents).toBe(
      Number.MAX_SAFE_INTEGER,
    );
    expect(validateBankTransaction(transaction)).toEqual([]);
    expect(bankTransactionValues(transaction).amount_cents).toBe(-15000);
  });

  it("rejects ambiguous prices, foreign reference types and malformed review history", () => {
    for (const amount of ["-1", "1.001", "1.000,00", "1e2", "90071992547409.92"]) {
      expect(
        validateCostPosting({ ...posting, amount_cents: amount }).map(({ key }) => key),
      ).toContain("amount_cents");
    }
    for (const change of [
      { amount_cents: "0" },
      { cost_posting_ids: [] },
      { cost_posting_ids: [invoice, invoice] },
      { cost_posting_ids: [community] },
      { payment_status: "unknown" },
      { value_date: "" },
      { receipt_state: "unknown" },
      { assignments: ["invalid"] },
      { corrects_id: invoice },
    ])
      expect(validateBankTransaction({ ...transaction, ...change })).not.toEqual([]);
    expect(
      validateBankTransaction({ ...transaction, payment_status: "prepared", value_date: "" }),
    ).toEqual([]);
    expect(
      validateCostPosting({
        ...posting,
        invoice_kind: "unknown",
        invoice_number: "",
        posted_on: "2026-02-31",
      }).map(({ key }) => key),
    ).toEqual(expect.arrayContaining(["invoice_kind", "invoice_number", "posted_on"]));
  });
});

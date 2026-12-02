import { isCalendarDate } from "../notes";
import { reviewedAssignment } from "./assignments";

type BalanceMovement = {
  readonly expectedBasis?: string | undefined;
  readonly amount_cents?: number | undefined;
  readonly payment_status?: string | undefined;
  readonly value_date?: string | undefined;
  readonly cost_posting_ids?: readonly string[] | undefined;
  readonly assignments?: readonly string[] | undefined;
};

type Balance =
  | { readonly state: "unclear" }
  | { readonly state: "open" | "settled" | "overpaid"; readonly cents: number };

const isOutflow = (amount: number | undefined): amount is number =>
  amount !== undefined && Number.isSafeInteger(amount) && amount < 0;

const paymentEffect = (status: string | undefined, day: string | undefined, debit: number) => {
  if (status === "prepared" || status === "reported_initiated") return 0;
  return status === "reported_paid" && day !== undefined && isCalendarDate(day) ? debit : undefined;
};

const contribution = (movement: BalanceMovement, postingId: string, basis: string) => {
  const { amount_cents: amount, payment_status: status, value_date: day } = movement;
  if (status === "cancelled") return 0;
  if (movement.cost_posting_ids?.length !== 1 || !isOutflow(amount)) return undefined;
  const assignment = reviewedAssignment(
    movement.assignments,
    postingId,
    movement.expectedBasis ?? basis,
  );
  if (assignment === undefined || assignment === "unclear") return undefined;
  return paymentEffect(status, day, assignment === "additional" ? amount : 0);
};

/** The caller supplies the relevant effective movements, including unresolved collective payments. */
export const documentedBalance = (
  payableCents: number | undefined,
  postingId: string,
  basis: string,
  movements: readonly BalanceMovement[],
): Balance => {
  if (payableCents === undefined || !Number.isSafeInteger(payableCents) || payableCents < 0) {
    return { state: "unclear" };
  }
  let cents = payableCents;
  for (const movement of movements) {
    const change = contribution(movement, postingId, basis);
    if (change === undefined) return { state: "unclear" };
    cents += change;
    if (!Number.isSafeInteger(cents)) return { state: "unclear" };
  }
  const state = cents < 0 ? "overpaid" : cents === 0 ? "settled" : "open";
  return { state, cents };
};

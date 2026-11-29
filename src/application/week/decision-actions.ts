import { Clock, Effect } from "effect";
import {
  canChooseDecision,
  decisionOptionFields,
  validateDecisionChoice,
  validateReviewOn,
  type DecisionCardIssue,
} from "../../domain/week";
import { today } from "../shell";
import { writeDecisionCardAction, type DecisionCard } from "./decision-cards";
import { InvalidDecisionCardError } from "./errors";

type PreparedDecision = {
  readonly card: DecisionCard;
  readonly choice: string;
  readonly note: string;
};

const invalid = (key: DecisionCardIssue["key"], code: DecisionCardIssue["code"]) =>
  new InvalidDecisionCardError({ issues: [{ key, code }] });

const checkCanChoose = (card: DecisionCard, day: string) =>
  canChooseDecision(card.values, day)
    ? Effect.void
    : Effect.fail(invalid("status", "decision.action-unavailable"));

const confirmDecision = ({ card, choice, note }: PreparedDecision) =>
  Effect.gen(function* () {
    yield* checkCanChoose(card, yield* today);
    const issue = validateDecisionChoice(card.values, choice);
    if (issue !== undefined) return yield* Effect.fail(invalid("choice", issue));

    const decided_at = new Date(yield* Clock.currentTimeMillis).toISOString();
    const text = note.trim();
    const confirmation_revision = (card.values.confirmation_revision ?? 0) + 1;
    if (!Number.isSafeInteger(confirmation_revision)) {
      return yield* Effect.fail(invalid("confirmation_revision", "field.number"));
    }
    const fields = { status: "decided", choice, decided_at, confirmation_revision };
    const patch =
      text === ""
        ? { set: fields, remove: ["note", "review_on"] }
        : { set: { ...fields, note: text }, remove: ["review_on"] };
    return yield* writeDecisionCardAction(card, patch, decisionOptionFields(choice));
  });

/** Each prepared choice commits independently. Expected failures are returned per card. */
export const confirmDecisions = (entries: readonly PreparedDecision[]) =>
  Effect.forEach(entries, (entry) =>
    Effect.match(confirmDecision(entry), {
      onSuccess: () => ({ id: entry.card.id, outcome: "confirmed" }) as const,
      onFailure: (error) => ({ id: entry.card.id, outcome: "failed", error }) as const,
    }),
  );

/** Schedules the next review of this card while leaving its matter and past choice intact. */
export const deferDecision = (card: DecisionCard, reviewOn: string) =>
  Effect.gen(function* () {
    const day = yield* today;
    yield* checkCanChoose(card, day);
    const issue = validateReviewOn(reviewOn, day);
    if (issue !== undefined) return yield* Effect.fail(invalid("review_on", issue));
    return yield* writeDecisionCardAction(card, {
      set: { status: "deferred", review_on: reviewOn },
    });
  });

/** Reopens for a fresh choice. The last confirmation stays recorded until it is replaced. */
export const reopenDecision = (card: DecisionCard) =>
  Effect.gen(function* () {
    if (card.values.status !== "decided") {
      return yield* Effect.fail(invalid("status", "decision.action-unavailable"));
    }
    return yield* writeDecisionCardAction(card, { set: { status: "open" }, remove: ["review_on"] });
  });

/** Withdraws the last confirmation while leaving its notes and linked matter as they are. */
export const withdrawDecision = (card: DecisionCard) =>
  Effect.gen(function* () {
    const { status, decided_at, choice } = card.values;
    if (status === "withdrawn" || decided_at === undefined || choice === undefined) {
      return yield* Effect.fail(invalid("status", "decision.action-unavailable"));
    }
    return yield* writeDecisionCardAction(card, {
      set: { status: "withdrawn" },
      remove: ["review_on"],
    });
  });

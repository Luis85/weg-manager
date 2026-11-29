import { Equal, Result } from "effect";
import { formInput, type Frontmatter, type FrontmatterPatch } from "../../domain/notes";
import {
  decisionCardType,
  decisionOptionFields,
  validateDecisionCard,
  type DecisionCardInput,
  type DecisionCardIssue,
} from "../../domain/week";
import type { FrontmatterChange } from "../notes";
import {
  DecisionCardAssociationError,
  DecisionCardChangedError,
  InvalidDecisionCardError,
} from "./errors";

export const actionState = ({
  status,
  choice,
  note,
  decided_at,
  review_on,
  confirmation_revision,
}: DecisionCardInput) => ({
  status,
  choice,
  note,
  decided_at,
  review_on,
  confirmation_revision,
});

const sameAssociation = (a: Frontmatter, b: Frontmatter): boolean =>
  a["community_id"] === b["community_id"] && Equal.equals(a["matter_ids"], b["matter_ids"]);

export const lockedOptionIssues = (
  before: DecisionCardInput,
  after: DecisionCardInput,
): readonly DecisionCardIssue[] =>
  decisionOptionFields(before.choice).flatMap((key) =>
    before[key] === after[key] ? [] : [{ key, code: "decision.confirmed-option-locked" }],
  );

export const guardMerged =
  (before: DecisionCardInput) =>
  (
    current: Frontmatter,
  ): Result.Result<
    void,
    DecisionCardAssociationError | DecisionCardChangedError | InvalidDecisionCardError
  > => {
    const merged = formInput(decisionCardType, current);
    if (!sameAssociation(merged, before)) return Result.fail(new DecisionCardAssociationError());
    if (!Equal.equals(actionState(merged), actionState(before))) {
      return Result.fail(new DecisionCardChangedError());
    }
    const issues = [...validateDecisionCard(merged), ...lockedOptionIssues(before, merged)];
    return issues.length === 0
      ? Result.succeed(undefined)
      : Result.fail(new InvalidDecisionCardError({ issues }));
  };

export const guardAction =
  (
    loaded: Frontmatter,
    patch: FrontmatterPatch,
    selectedFields: readonly string[],
  ): FrontmatterChange<DecisionCardAssociationError | DecisionCardChangedError> =>
  (current) => {
    const before = formInput(decisionCardType, loaded);
    const now = formInput(decisionCardType, current);
    // Compare the saved list as written. The form's scalar-to-list coercion is for repairs only.
    if (!sameAssociation(current, loaded)) {
      return Result.fail(new DecisionCardAssociationError());
    }
    if (
      current["schema"] !== loaded["schema"] ||
      current["id"] !== loaded["id"] ||
      !Equal.equals(actionState(now), actionState(before)) ||
      lockedOptionIssues(before, now).length > 0 ||
      selectedFields.some((key) => !Equal.equals(current[key], loaded[key]))
    ) {
      return Result.fail(new DecisionCardChangedError());
    }
    return Result.succeed(patch);
  };

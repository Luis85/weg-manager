import type { DecisionCard } from "../../application/week";
import { DECISION_OPTION_SLOTS, validateDecisionChoice } from "../../domain/week";

/** Pick only complete options, preserving their stable slot ids. */
export const decisionChoices = (values: DecisionCard["values"]) =>
  DECISION_OPTION_SLOTS.flatMap(({ id, label }) => {
    const title = values[label];
    return title === undefined || validateDecisionChoice(values, id) !== undefined
      ? []
      : [{ value: id, label: title }];
  });

export const decisionChoiceLabel = (values: DecisionCard["values"], choice: string) => {
  const key = DECISION_OPTION_SLOTS.find(({ id }) => id === choice)?.label;
  return key === undefined ? undefined : values[key];
};

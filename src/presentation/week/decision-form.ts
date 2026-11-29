import type { DecisionCardFields, DecisionCardIssue } from "../../domain/week";
import type { useRecordForm } from "../notes";

/** The TanStack fields and validators shared by the card's inputs. */
export type DecisionForm = Pick<
  ReturnType<typeof useRecordForm<DecisionCardFields, DecisionCardIssue>>,
  "form" | "validators" | "errorOf"
>;

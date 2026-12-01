import type { UserMessage } from "../shell";
import type {
  InvalidDispatchError,
  InvalidEscalationAssignmentError,
  InvalidEscalationDecisionError,
  InvalidMessageBundleError,
  InvalidOutputError,
  InvalidOwnerInformationError,
} from "./errors";
import type { OutboxCatalog } from "./i18n/catalog";

export const describeOutboxError = (
  error:
    | InvalidMessageBundleError
    | InvalidOwnerInformationError
    | InvalidDispatchError
    | InvalidEscalationAssignmentError
    | InvalidEscalationDecisionError
    | InvalidOutputError,
  catalog: OutboxCatalog,
): UserMessage => {
  switch (error._tag) {
    case "InvalidEscalationDecisionError":
      return { severity: "warning", ...catalog.escalationDecision.errors[error.reason] };
    case "InvalidEscalationAssignmentError":
      return { severity: "warning", ...catalog.escalation.errors[error.reason] };
    case "InvalidDispatchError":
      return { severity: "warning", ...catalog.dispatch.errors[error.reason] };
    case "InvalidOwnerInformationError":
      return { severity: "warning", ...catalog.owner.errors[error.reason] };
    case "InvalidMessageBundleError":
      return { severity: "warning", ...catalog.errors[error.reason] };
    case "InvalidOutputError":
      return { severity: "warning", ...catalog.output.errors[error.reason] };
  }
};

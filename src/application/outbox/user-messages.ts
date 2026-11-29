import type { UserMessage } from "../shell";
import type {
  InvalidDispatchError,
  InvalidMessageBundleError,
  InvalidOwnerInformationError,
} from "./errors";
import type { OutboxCatalog } from "./i18n/catalog";

export const describeOutboxError = (
  error: InvalidMessageBundleError | InvalidOwnerInformationError | InvalidDispatchError,
  catalog: OutboxCatalog,
): UserMessage => {
  switch (error._tag) {
    case "InvalidDispatchError":
      return { severity: "warning", ...catalog.dispatch.errors[error.reason] };
    case "InvalidOwnerInformationError":
      return { severity: "warning", ...catalog.owner.errors[error.reason] };
    case "InvalidMessageBundleError":
      return { severity: "warning", ...catalog.errors[error.reason] };
  }
};

import type { UserMessage } from "../shell";
import type { InvalidMessageBundleError, InvalidOwnerInformationError } from "./errors";
import type { OutboxCatalog } from "./i18n/catalog";

export const describeOutboxError = (
  error: InvalidMessageBundleError | InvalidOwnerInformationError,
  catalog: OutboxCatalog,
): UserMessage => ({
  severity: "warning",
  ...(error._tag === "InvalidOwnerInformationError"
    ? catalog.owner.errors[error.reason]
    : catalog.errors[error.reason]),
});

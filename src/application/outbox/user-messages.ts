import type { UserMessage } from "../shell";
import type { InvalidMessageBundleError } from "./errors";
import type { OutboxCatalog } from "./i18n/catalog";

export const describeOutboxError = (
  error: InvalidMessageBundleError,
  catalog: OutboxCatalog,
): UserMessage => ({ severity: "warning", ...catalog.errors[error.reason] });

import { Context, Effect, Layer, Result, Semaphore } from "effect";
import {
  parseRetentionHistory,
  validateRetentionDecision,
  type RetentionDecision,
} from "../../domain/matters";
import type { Frontmatter } from "../../domain/notes";
import { InvalidRetentionDecisionError } from "./errors";

export type { RetentionDecision };

export type RemovalReference = {
  readonly path: string;
  readonly kind: "reference" | "copy" | "unsupported";
};

export const RETENTION_HISTORY = "retention_history";

class OriginalRetentionWrites extends Context.Service<
  OriginalRetentionWrites,
  Semaphore.Semaphore
>()("weg-manager/application/OriginalRetentionWrites") {}

export const originalRetentionWritesLayer = Layer.effect(
  OriginalRetentionWrites,
  Semaphore.make(1),
);

/** Keeps known attachment writes and clipboard handoff ordered with removal in this runtime. */
export const withOriginalRetentionPermit = <A, E, R>(work: Effect.Effect<A, E, R>) =>
  OriginalRetentionWrites.use((lock) => lock.withPermit(work));

export const checkRetentionDecision = (input: RetentionDecision) =>
  validateRetentionDecision(input) === undefined
    ? Effect.void
    : Effect.fail(new InvalidRetentionDecisionError({ reason: "invalid" }));

type Target =
  | { readonly kind: "source-text" | "original" }
  | { readonly kind: "history-text"; readonly entryId: string };

export const appendRetentionDecision = (
  frontmatter: Frontmatter,
  target: Target,
  input: RetentionDecision,
  at: string,
) => {
  const history = parseRetentionHistory(frontmatter[RETENTION_HISTORY]);
  if (history === undefined)
    return Result.fail(new InvalidRetentionDecisionError({ reason: "history" }));
  const entry = {
    target: target.kind,
    ...(target.kind === "history-text" ? { entry_id: target.entryId } : {}),
    decision: input.decision,
    reason: input.reason,
    at,
  };
  const serialized = JSON.stringify(entry);
  if (parseRetentionHistory([serialized]) === undefined)
    return Result.fail(new InvalidRetentionDecisionError({ reason: "invalid" }));
  return Result.succeed([...history.map((event) => JSON.stringify(event)), serialized]);
};

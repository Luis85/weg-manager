import { Clock, Effect, Equal, Result } from "effect";
import {
  SOURCE_CLASSIFICATIONS,
  eventsForSourceTarget,
  parseSourceClassificationHistory,
  validateSourceClassification,
  type SourceClassification,
  type SourceClassificationEvent,
  type SourceClassificationInput,
  type SourceClassificationTarget,
} from "../../domain/matters";
import type { Frontmatter } from "../../domain/notes";
import { NoteStore, VaultFiles, type Note } from "../notes";
import { withOriginalRetentionPermit } from "./private-content-decision";
import {
  CLASSIFICATION_HISTORY,
  classificationOriginals,
  currentClassificationSource,
  fingerprintOriginal,
  invalidClassification,
  sameSourceMetadata,
  scopedOriginalFingerprint,
  textFingerprint,
  type LiveClassificationSource,
} from "./source-classification-proof";
import type { Source } from "./sources";

type ReviewState = "unclassified" | "unreviewed" | "reviewed" | "stale" | "unavailable";

export type ClassifiedSourceItem = {
  readonly target: SourceClassificationTarget;
  readonly classification?: SourceClassification;
  readonly state: ReviewState;
  readonly fingerprint?: string;
  readonly history: readonly SourceClassificationEvent[];
};

const TEXT = { kind: "text" } as const;

const stateOf = (
  fingerprint: string | undefined,
  previous: SourceClassificationEvent | undefined,
): ReviewState => {
  if (fingerprint === undefined) return "unavailable";
  if (previous === undefined) return "unclassified";
  if (fingerprint !== previous.fingerprint) return "stale";
  return previous.reviewed ? "reviewed" : "unreviewed";
};

const itemOf = (
  target: SourceClassificationTarget,
  fingerprint: string | undefined,
  history: readonly SourceClassificationEvent[],
): ClassifiedSourceItem => {
  const relative = eventsForSourceTarget(history, target);
  const previous = relative.at(-1);
  return {
    target,
    ...(fingerprint === undefined ? {} : { fingerprint }),
    ...(previous === undefined ? {} : { classification: previous.classification }),
    state: stateOf(fingerprint, previous),
    history: relative,
  };
};

const historyOf = (frontmatter: Frontmatter) => {
  const history = parseSourceClassificationHistory(frontmatter[CLASSIFICATION_HISTORY]);
  return history === undefined
    ? Effect.fail(invalidClassification("history"))
    : Effect.succeed(history);
};

/** Project the actual source and each original independently, even while metadata is catching up. */
export const readSourceClassification = (source: Source) =>
  Effect.gen(function* () {
    const live = yield* currentClassificationSource(source);
    const history = yield* historyOf(live.frontmatter);
    const text = itemOf(TEXT, yield* textFingerprint(live), history);
    const originals = yield* Effect.forEach(
      yield* classificationOriginals(live),
      (original) =>
        Effect.map(fingerprintOriginal(live, original), (fingerprint) =>
          itemOf({ kind: "original", path: original.path }, fingerprint, history),
        ),
      { concurrency: 2 },
    );
    return { body: live.body, text, originals };
  });

type CheckedProof = {
  readonly live: LiveClassificationSource;
  readonly target: SourceClassificationTarget;
  readonly history: readonly SourceClassificationEvent[];
  readonly fingerprint: string;
};

const checkProof = (source: Source, shown: ClassifiedSourceItem) =>
  Effect.gen(function* () {
    const live = yield* currentClassificationSource(source);
    const history = eventsForSourceTarget(yield* historyOf(live.frontmatter), shown.target);
    const target = shown.target;
    const fingerprint = yield* target.kind === "text"
      ? textFingerprint(live)
      : scopedOriginalFingerprint(live, target.path);
    if (
      fingerprint === undefined ||
      fingerprint !== shown.fingerprint ||
      !Equal.equals(history, shown.history)
    )
      return yield* Effect.fail(invalidClassification("stale"));
    const checked: CheckedProof = { live, target, history, fingerprint };
    return checked;
  });

const checkBeforeAppend = (actual: Frontmatter, body: string | undefined, proof: CheckedProof) => {
  if (!sameSourceMetadata(proof.live.frontmatter, actual))
    return Result.fail(invalidClassification("stale"));
  if (proof.target.kind === "text" && body !== proof.live.body)
    return Result.fail(invalidClassification("stale"));
  const raw = actual[CLASSIFICATION_HISTORY];
  const history = parseSourceClassificationHistory(raw);
  if (history === undefined) return Result.fail(invalidClassification("history"));
  if (!Equal.equals(eventsForSourceTarget(history, proof.target), proof.history))
    return Result.fail(invalidClassification("stale"));
  // Parsing above checked that every retained entry is a JSON string.
  return Result.succeed((raw as readonly string[] | undefined) ?? []);
};

const appendEvent = (
  proof: CheckedProof,
  classification: SourceClassification,
  reviewed: boolean,
  reason?: string,
) =>
  Effect.gen(function* () {
    const { fingerprint, target, history, live } = proof;
    const at = new Date(yield* Clock.currentTimeMillis).toISOString();
    const event: SourceClassificationEvent = {
      target: target.kind,
      ...(target.kind === "original" ? { path: target.path } : {}),
      at,
      previous: history.at(-1)?.classification ?? null,
      classification,
      reviewed,
      fingerprint,
      ...(reason === undefined || reason === "" ? {} : { reason }),
    };
    return yield* NoteStore.use((store) =>
      store.update(live.path, (actual, body) =>
        Result.map(checkBeforeAppend(actual, body, proof), (raw) => ({
          set: { [CLASSIFICATION_HISTORY]: [...raw, JSON.stringify(event)] },
        })),
      ),
    );
  });

export const classifySourceContent = (
  source: Source,
  shown: ClassifiedSourceItem,
  input: SourceClassificationInput,
) =>
  Effect.gen(function* () {
    const proof = yield* checkProof(source, shown);
    const last = proof.history.at(-1)?.classification;
    const issues = validateSourceClassification(input, last);
    const choice = SOURCE_CLASSIFICATIONS.find(
      (classification) => classification === input.classification,
    );
    if (choice === undefined || issues.length > 0)
      return yield* Effect.fail(invalidClassification("field", issues));
    if (choice === last) {
      const note: Note = { path: proof.live.path, frontmatter: proof.live.frontmatter };
      return note;
    }
    return yield* appendEvent(proof, choice, false, input.reason.trim());
  }).pipe(withOriginalRetentionPermit);

export const confirmSourceClassification = (source: Source, shown: ClassifiedSourceItem) =>
  Effect.gen(function* () {
    const proof = yield* checkProof(source, shown);
    const classification = proof.history.at(-1)?.classification;
    if (classification !== "information")
      return yield* Effect.fail(invalidClassification("review"));
    return yield* appendEvent(proof, classification, true);
  }).pipe(withOriginalRetentionPermit);

/** Open only the still-linked original the user actually selected for inspection. */
export const openClassifiedOriginal = (source: Source, shown: ClassifiedSourceItem) =>
  Effect.gen(function* () {
    const proof = yield* checkProof(source, shown);
    if (proof.target.kind !== "original") return yield* Effect.fail(invalidClassification("scope"));
    const files = yield* VaultFiles;
    return yield* files.open(proof.target.path);
  });

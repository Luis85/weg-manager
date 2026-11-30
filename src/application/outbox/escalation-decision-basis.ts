import { Effect, Equal, Result } from "effect";
import { matterType } from "../../domain/matters";
import { parseSchemaMarker, type Frontmatter } from "../../domain/notes";
import {
  assessEscalation,
  isActiveEscalationPause,
  isActiveManagerPromise,
  lastEscalationPause,
} from "../../domain/outbox";
import { weekStartOf } from "../../domain/week";
import { contactList } from "../contacts";
import { matterList, sourceList } from "../matters";
import { noteSnapshot, NoteStore, VaultFiles, type Note, type NoteIndexReadError } from "../notes";
import { SettingsService, today } from "../shell";
import { availableAttachments } from "./attachments";
import { dispatchCorrectionList, dispatchList } from "./dispatch-records";
import { escalationAssignmentList } from "./escalation-assignments";
import { escalationCases, type EscalationCase } from "./escalation-cases";
import {
  escalationDecisionHistory,
  invalidEscalationDecision,
  withEscalationDecisionWrite,
  type DecisionScope,
  type EscalationApprovalBasis,
} from "./escalation-decision-records";
import { requireLive } from "./live-records";
import { sha256 } from "./owner-information-scope";

export const decisionScopeOf = (entry: EscalationCase) => {
  const { id, values } = entry.matter;
  return id === undefined || values.community_id === undefined
    ? Effect.fail(invalidEscalationDecision("scope"))
    : Effect.succeed({ matterId: id, communityId: values.community_id });
};

export const currentDecisionMatter = (scope: DecisionScope) =>
  Effect.gen(function* () {
    const matter = yield* requireLive(
      matterType,
      yield* noteSnapshot(matterType),
      scope.matterId,
    ).pipe(
      Effect.catchTag("InvalidMessageBundleError", () =>
        Effect.fail(invalidEscalationDecision("scope")),
      ),
    );
    if (
      matter.values.community_id !== scope.communityId ||
      !isActiveManagerPromise(matter.values)
    ) {
      return yield* Effect.fail(invalidEscalationDecision("scope"));
    }
    return matter;
  });

type Snapshot<T> = {
  readonly records: readonly T[];
  readonly ready: boolean;
  readonly failure: NoteIndexReadError | undefined;
};

const readyRows = <T, R>(read: Effect.Effect<Snapshot<T>, never, R>) =>
  Effect.gen(function* () {
    const { records, ready, failure } = yield* read;
    if (failure !== undefined) return yield* Effect.fail(failure);
    return ready ? records : yield* Effect.fail(invalidEscalationDecision("stale"));
  });

const currentRows = Effect.all({
  matters: readyRows(matterList),
  contacts: readyRows(contactList),
  dispatches: readyRows(dispatchList),
  assignments: readyRows(escalationAssignmentList),
  corrections: readyRows(dispatchCorrectionList),
  sources: readyRows(sourceList),
  today,
});

const currentCase = (shown: EscalationCase, scope: DecisionScope) =>
  Effect.gen(function* () {
    const current = escalationCases(yield* currentRows).find(
      (row) => row.matter.id === scope.matterId,
    );
    if (current === undefined || current.matter.values.community_id !== scope.communityId) {
      return yield* Effect.fail(invalidEscalationDecision("scope"));
    }
    if (!Equal.equals(current.reviewRecords, shown.reviewRecords)) {
      return yield* Effect.fail(invalidEscalationDecision("stale"));
    }
    return current;
  });

const hasMatter = (value: unknown, id: string): boolean =>
  Array.isArray(value) ? value.includes(id) : value === id;

const unassigned = (value: unknown): boolean =>
  (value ?? undefined) === undefined || (Array.isArray(value) && value.length === 0);

const maybeBundle = (raw: Frontmatter): boolean =>
  (raw["message_bundle_id"] ?? undefined) !== undefined ||
  (raw["owner_information_id"] ?? undefined) === undefined;

const scopeOf = (entry: EscalationCase) => ({
  communityId: entry.matter.values.community_id,
  matterId: entry.matter.id ?? "",
  responsibleId: entry.matter.values.responsible_id,
  receipts: new Set(entry.dispatches.map((row) => row.id)),
});

type EvidenceScope = ReturnType<typeof scopeOf>;

const linkedReceipt = (raw: Frontmatter, scope: EvidenceScope): boolean => {
  const id = raw["dispatch_id"];
  return typeof id === "string" && scope.receipts.has(id);
};

const relevantDispatch = (raw: Frontmatter, scope: EvidenceScope): boolean =>
  raw["recipient_id"] === scope.responsibleId &&
  maybeBundle(raw) &&
  hasMatter(raw["matter_ids"], scope.matterId);

const candidate = ({ frontmatter: raw }: Note, scope: EvidenceScope): boolean => {
  if (raw["community_id"] !== scope.communityId) return false;
  const marker = parseSchemaMarker(raw["schema"]);
  if (marker.kind !== "record") return false;
  switch (marker.type) {
    case "source":
      return unassigned(raw["matter_ids"]) || hasMatter(raw["matter_ids"], scope.matterId);
    case "dispatch":
      return relevantDispatch(raw, scope);
    case "escalation-assignment":
      return raw["matter_id"] === scope.matterId && linkedReceipt(raw, scope);
    case "dispatch-correction":
      return linkedReceipt(raw, scope);
    default:
      return false;
  }
};

const checkExtraEvidence = (entry: EscalationCase) =>
  Effect.gen(function* () {
    const notes = yield* NoteStore.use((store) => store.list);
    const expected = new Set(entry.reviewRecords.map((row) => row.path));
    const scope = scopeOf(entry);
    if (notes.some((note) => !expected.has(note.path) && candidate(note, scope))) {
      return yield* Effect.fail(invalidEscalationDecision("stale"));
    }
  });

/** No-op rereads verify authored metadata. Matter history and source bodies are exact evidence. */
const readReviewRecords = (entry: EscalationCase) =>
  NoteStore.use((store) =>
    Effect.forEach(entry.reviewRecords, (expected) =>
      Effect.gen(function* () {
        const actual = yield* store.update(expected.path, () => Result.succeed({}));
        if (!Equal.equals(actual.frontmatter, expected.frontmatter)) {
          return yield* Effect.fail(invalidEscalationDecision("stale"));
        }
        const body = expected.withBody ? yield* store.readBody(expected.path) : undefined;
        return [
          expected.path,
          Object.entries(actual.frontmatter).toSorted(([a], [b]) => a.localeCompare(b)),
          body,
        ];
      }).pipe(
        Effect.catchTag("NoteNotFoundError", () => Effect.fail(invalidEscalationDecision("stale"))),
      ),
    ),
  );

const originalDigests = (scope: DecisionScope) =>
  Effect.gen(function* () {
    const matterIndex = yield* noteSnapshot(matterType);
    const originals = yield* availableAttachments(scope.communityId, [scope.matterId], matterIndex);
    const paths = originals.map(({ path }) => path).toSorted();
    const files = yield* VaultFiles;
    return yield* Effect.forEach(paths, (path) =>
      Effect.gen(function* () {
        const bytes = yield* files.read(path);
        if (bytes === undefined) return yield* Effect.fail(invalidEscalationDecision("stale"));
        return [path, yield* sha256(bytes)];
      }),
    );
  });

type History = Effect.Success<ReturnType<typeof escalationDecisionHistory>>;

export const readBasisFor = (entry: EscalationCase, scope: DecisionScope, history: History) =>
  Effect.gen(function* () {
    const current = yield* currentCase(entry, scope);
    if (
      history.latest !== undefined &&
      isActiveEscalationPause(history.latest.values, current.evidence.today)
    ) {
      return yield* Effect.fail(invalidEscalationDecision("paused"));
    }
    const proposal = assessEscalation(current.evidence, true);
    if (proposal.kind !== "suggest")
      return yield* Effect.fail(invalidEscalationDecision("ineligible"));
    const { weekStart } = yield* SettingsService.use((settings) => settings.current);
    const weekOf = weekStartOf(current.evidence.today, weekStart);
    yield* checkExtraEvidence(current);
    const notes = yield* readReviewRecords(current);
    const originals = yield* originalDigests(scope);
    const lastPause = lastEscalationPause(history.history)?.id;
    // Keep the reviewed stage and evidence stable when only the day-derived work default moves.
    const digestInput = JSON.stringify([
      scope.matterId,
      scope.communityId,
      lastPause,
      notes,
      originals,
    ]);
    const evidenceDigest = yield* sha256(new TextEncoder().encode(digestInput));
    return {
      evidence: current.evidence,
      basis: {
        ...scope,
        weekOf,
        assessedOn: current.evidence.today,
        stage: proposal.stage,
        evidenceDigest,
        dispatchId: current.dispatch?.id,
        suggestedReplyOn: proposal.suggestedResponseDueOn,
      } satisfies EscalationApprovalBasis,
    };
  });

/** Builds the whole current review basis without writing an approval or a draft. */
export const readEscalationApprovalBasis = (entry: EscalationCase) =>
  withEscalationDecisionWrite((pending) =>
    Effect.gen(function* () {
      const scope = yield* decisionScopeOf(entry);
      const history = yield* escalationDecisionHistory(scope, pending);
      return (yield* readBasisFor(entry, scope, history)).basis;
    }),
  );

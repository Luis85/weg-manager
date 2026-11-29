import { Effect, Equal, Result } from "effect";
import {
  dispatchCorrectionType,
  dispatchOriginOf,
  dispatchType,
  validDispatchCorrection,
  type DispatchFields,
  type DispatchIssue,
  type DispatchOrigin,
} from "../../domain/outbox";
import { defineRecords, noteSnapshot, type RecordRow } from "../notes";
import { today } from "../shell";
import { InvalidDispatchError } from "./errors";
import { requireLive } from "./live-records";

export type Dispatch = RecordRow<DispatchFields>;
export type DispatchCorrection = RecordRow<typeof dispatchCorrectionType.fields>;

const dispatches = defineRecords({
  type: dispatchType,
  title: "title",
  fallbackName: (values) => values.community_id,
  log: "dispatch",
});

const corrections = defineRecords({
  type: dispatchCorrectionType,
  title: "title",
  fallbackName: (values) => values.dispatch_id,
  log: "dispatch-corrections",
});

export const dispatchList = dispatches.list;
export const dispatchListChanges = dispatches.changes;
export const dispatchCorrectionList = corrections.list;
export const dispatchCorrectionListChanges = corrections.changes;

export const invalidDispatch = (
  reason: InvalidDispatchError["reason"],
  issues: readonly DispatchIssue[] = [],
) => new InvalidDispatchError({ reason, issues });

export const requireDispatch = (id: string) =>
  Effect.gen(function* () {
    const index = yield* noteSnapshot(dispatchType);
    const note = yield* requireLive(dispatchType, index, id).pipe(
      Effect.catchTag("InvalidMessageBundleError", () => Effect.fail(invalidDispatch("scope"))),
    );
    const origin = dispatchOriginOf(note.values);
    if (origin === undefined || note.issues.length > 0) {
      return yield* Effect.fail(invalidDispatch("scope"));
    }
    return { note, origin };
  });

export const requireShownDispatch = (shown: Dispatch) =>
  Effect.gen(function* () {
    if (shown.id === undefined || !shown.editable) {
      return yield* Effect.fail(invalidDispatch("scope"));
    }
    const confirmed = yield* requireDispatch(shown.id);
    if (!Equal.equals(confirmed.note.values, shown.values)) {
      return yield* Effect.fail(invalidDispatch("stale"));
    }
    return confirmed;
  });

export const matchingResend = (
  prior: Effect.Success<ReturnType<typeof requireDispatch>>,
  origin: DispatchOrigin,
  communityId: string,
) =>
  prior.origin.kind === origin.kind &&
  prior.origin.id === origin.id &&
  prior.note.values.community_id === communityId;

/** Appends a local annotation. The previously recorded dispatch stays untouched. */
export const recordDispatchCorrection = (dispatch: Dispatch, remark: string) =>
  Effect.gen(function* () {
    if (!validDispatchCorrection(remark)) {
      return yield* Effect.fail(
        invalidDispatch("field", [{ key: "remark", code: "correction.required" }]),
      );
    }
    const { note } = yield* requireShownDispatch(dispatch);
    const parsed = dispatchCorrectionType.parse({
      title: note.values.title,
      community_id: note.values.community_id,
      dispatch_id: note.id,
      corrected_on: yield* today,
      remark: remark.trim(),
    });
    if (Result.isFailure(parsed)) return yield* Effect.fail(invalidDispatch("scope"));
    return yield* corrections.create(parsed.success);
  });

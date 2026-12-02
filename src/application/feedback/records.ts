import { Effect, Result } from "effect";
import {
  feedbackValues,
  isValidReassessment,
  productFeedbackType,
  reassessmentValue,
  type ProductFeedbackInput,
  type ReassessmentInput,
} from "../../domain/feedback";
import { editedValues, formInput } from "../../domain/notes";
import {
  defineRecords,
  NoteNotFoundError,
  NoteStore,
  NoteWriteRefusedError,
  noteSnapshot,
  type RecordRow,
} from "../notes";
import { InvalidProductFeedbackError, InvalidReassessmentError } from "./errors";

type Fields = typeof productFeedbackType.fields;
export type ProductFeedback = RecordRow<Fields>;

const records = defineRecords({
  type: productFeedbackType,
  title: "flow",
  fallbackName: () => "product-feedback",
  log: "feedback",
});

export const productFeedbackList = records.list;
export const productFeedbackListChanges = records.changes;

const validValues = (input: Readonly<Record<string, unknown>>) =>
  Effect.fromResult(
    Result.mapError(
      productFeedbackType.parse(input),
      (issues) => new InvalidProductFeedbackError({ issues }),
    ),
  );

export const createProductFeedback = (input: ProductFeedbackInput) =>
  Effect.flatMap(validValues(feedbackValues(input)), (values) => records.create(values));

export const updateProductFeedback = (record: ProductFeedback, input: ProductFeedbackInput) =>
  Effect.gen(function* () {
    const loaded = formInput(productFeedbackType, record.frontmatter);
    const draft = { ...feedbackValues(input), reassessments: record.values.reassessments };
    const form = { ...loaded, ...input };
    const edited = editedValues(productFeedbackType, form, draft, record.frontmatter);
    const values = yield* validValues(edited);
    return yield* records.update(record, values);
  });

export const indexedFeedbackPath = (id: string) =>
  Effect.gen(function* () {
    const snapshot = yield* noteSnapshot(productFeedbackType);
    if (snapshot.failure !== undefined) return yield* Effect.fail(snapshot.failure);
    const found = snapshot.byId.get(id);
    if (found === undefined) return yield* Effect.fail(new NoteNotFoundError());
    if (found.issues.some(({ code }) => code === "id.duplicate")) {
      return yield* Effect.fail(new NoteWriteRefusedError({ reason: "duplicate-id" }));
    }
    return found.path;
  });

export const editableFeedback = (
  note: Parameters<typeof productFeedbackType.decode>[0],
  id: string,
) => {
  const decoded = productFeedbackType.decode(note);
  return decoded.kind === "editable" && decoded.id === id
    ? Result.succeed(decoded)
    : Result.fail(new NoteWriteRefusedError({ reason: "identity" }));
};

export const appendReassessment = (record: ProductFeedback, input: ReassessmentInput) =>
  Effect.gen(function* () {
    if (!isValidReassessment(input)) {
      return yield* Effect.fail(new InvalidReassessmentError({ reason: "field" }));
    }
    if (!record.editable || record.id === undefined) {
      return yield* Effect.fail(new NoteWriteRefusedError({ reason: "identity" }));
    }
    const id = record.id;
    const path = yield* indexedFeedbackPath(id);
    const entry = reassessmentValue(input);
    return yield* NoteStore.use((store) =>
      store.update(path, (frontmatter) =>
        Result.flatMap(editableFeedback({ path, frontmatter }, id), ({ values, issues }) =>
          issues.some((issue) => issue.key === "reassessments")
            ? Result.fail(new InvalidReassessmentError({ reason: "history" }))
            : Result.succeed({ set: { reassessments: [...(values.reassessments ?? []), entry] } }),
        ),
      ),
    );
  });

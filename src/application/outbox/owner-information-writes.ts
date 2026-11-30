import { Effect, Equal, Result } from "effect";
import { editedValues, formInput, type FormDraft } from "../../domain/notes";
import {
  ownerInformationContent,
  ownerInformationRevision,
  ownerInformationType,
  ownerInformationValues,
  validateOwnerInformationInput,
  type OwnerInformationFields,
  type OwnerInformationInput,
} from "../../domain/outbox";
import { withOriginalRetentionPermit } from "../matters";
import {
  editChange,
  NoteStore,
  type NoteEditConflictError,
  type NoteWriteRefusedError,
} from "../notes";
import type { InvalidOwnerInformationError } from "./errors";
import {
  authoredOwnerIssues,
  guardOwnerInformation,
  invalidOwnerInformation,
  ownerRecords,
  ownerReference,
  withOwnerInformationWrite,
  type OwnerInformation,
} from "./owner-information-records";
import { checkOwnerInformationScope } from "./owner-information-scope";

const checked = (input: OwnerInformationInput, draft: FormDraft<OwnerInformationFields>) =>
  Effect.gen(function* () {
    const issues = validateOwnerInformationInput(input);
    if (issues.length > 0) return yield* Effect.fail(invalidOwnerInformation("field", issues));
    const parsed = ownerInformationType.parse(draft);
    if (Result.isFailure(parsed)) {
      return yield* Effect.die(
        new Error("Owner information validation passed invalid field values."),
      );
    }
    return parsed.success;
  });

export const createOwnerInformation = (input: OwnerInformationInput) =>
  withOwnerInformationWrite(
    Effect.gen(function* () {
      const values = yield* checked(input, ownerInformationValues(input));
      yield* checkOwnerInformationScope(ownerInformationContent(values));
      return yield* ownerRecords.create(values);
    }),
  ).pipe(withOriginalRetentionPermit);

export const updateOwnerInformation = (owner: OwnerInformation, input: OwnerInformationInput) =>
  withOwnerInformationWrite(
    Effect.gen(function* () {
      if (input.community_id !== owner.values.community_id) {
        return yield* Effect.fail(invalidOwnerInformation("scope"));
      }
      const ref = yield* ownerReference(owner);
      const loaded = formInput(ownerInformationType, owner.frontmatter);
      const proof = { review_de: owner.values.review_de, review_en: owner.values.review_en };
      const edited = editedValues(
        ownerInformationType,
        { ...input, review_de: loaded.review_de, review_en: loaded.review_en },
        ownerInformationValues(input),
        owner.frontmatter,
      );
      const values = yield* checked(input, { ...edited, ...proof });
      const content = ownerInformationContent(values);
      yield* checkOwnerInformationScope(content);
      const original = ownerInformationRevision(ref.id, ownerInformationContent(owner.values));
      const revised = ownerInformationRevision(ref.id, content);
      const merge = editChange(ownerInformationType, owner.frontmatter, values);
      const loadedIssues = authoredOwnerIssues(ownerInformationType.check(owner.frontmatter));
      const store = yield* NoteStore;
      return yield* store.update(
        ref.path,
        guardOwnerInformation<
          InvalidOwnerInformationError | NoteEditConflictError | NoteWriteRefusedError
        >(ref, original, (current, raw) => {
          const currentIssues = authoredOwnerIssues(current.issues);
          if (currentIssues.some(({ key }) => !Equal.equals(raw[key], owner.frontmatter[key]))) {
            return Result.fail(invalidOwnerInformation("stale"));
          }
          if (original === revised && loadedIssues.length === 0 && currentIssues.length === 0) {
            return Result.succeed({});
          }
          // The ordinary merge omits an unset value if it was also invalid when loaded.
          const repaired = currentIssues.map(({ key }) => key).filter((key) => !(key in values));
          return Result.map(merge(raw), (patch) => ({
            ...patch,
            remove: [...new Set([...(patch.remove ?? []), ...repaired, "review_de", "review_en"])],
          }));
        }),
      );
    }),
  ).pipe(withOriginalRetentionPermit);

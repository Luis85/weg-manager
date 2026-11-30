import { Effect, Equal, Result } from "effect";
import {
  canSetMatterUrgency,
  matterType,
  sourceType,
  validateMatterUrgency,
  type MatterUrgencyInput,
} from "../../domain/matters";
import type { Frontmatter, FrontmatterPatch, NoteFields, NoteType } from "../../domain/notes";
import { NoteStore, noteSnapshot, readCurrentNote } from "../notes";
import { today } from "../shell";
import { InvalidMatterUrgencyError, InvalidPortalReviewError } from "./errors";
import type { Matter } from "./list";
import type { Source } from "./sources";

const URGENCY_KEYS = ["urgency", "urgency_reason", "urgency_note"] as const;
const PORTAL_MARK = "portal_reviewed_on";

const MATCH_URGENCY = [
  "id",
  "schema",
  "community_id",
  "status",
  "outcome",
  "due_on",
  "due_kind",
  "due_checked",
  "follow_up_on",
  "split_into_ids",
  "merged_into_id",
  ...URGENCY_KEYS,
] as const;

const MATCH_PORTAL = [
  "id",
  "schema",
  ...sourceType.keys.filter((key) => key !== PORTAL_MARK && key !== "classification_history"),
];

const compare = (shown: Frontmatter, actual: Frontmatter, keys: readonly string[]) =>
  keys.every((key) => Equal.equals(shown[key], actual[key]));

const currentPath = <F extends NoteFields, E>(type: NoteType<F>, id: string, outOfScope: E) =>
  Effect.gen(function* () {
    const snapshot = yield* noteSnapshot(type);
    if (snapshot.failure !== undefined) return yield* Effect.fail(snapshot.failure);
    const current = snapshot.byId.get(id);
    return current?.kind === "editable" ? current.path : yield* Effect.fail(outOfScope);
  });

const urgencyOf = ({ urgency, reason, note }: MatterUrgencyInput): FrontmatterPatch => {
  if (urgency === "") return { remove: URGENCY_KEYS };
  const set = {
    urgency,
    ...(urgency === "urgent" ? { urgency_reason: reason } : {}),
    ...(note.trim() === "" ? {} : { urgency_note: note.trim() }),
  };
  return { set, remove: URGENCY_KEYS.filter((key) => !(key in set)) };
};

export const setMatterUrgency = (matter: Matter, input: MatterUrgencyInput) =>
  Effect.gen(function* () {
    const issues = validateMatterUrgency(input);
    if (issues.length > 0)
      return yield* Effect.fail(new InvalidMatterUrgencyError({ reason: "field", issues }));
    const scope = new InvalidMatterUrgencyError({ reason: "scope", issues: [] });
    if (!matter.editable || matter.id === undefined || !canSetMatterUrgency(matter.values))
      return yield* Effect.fail(scope);
    if (matter.values.community_id === undefined) return yield* Effect.fail(scope);
    const path = yield* currentPath(matterType, matter.id, scope);
    return yield* NoteStore.use((store) =>
      store.update(path, (actual) =>
        compare(matter.frontmatter, actual, MATCH_URGENCY)
          ? Result.succeed(urgencyOf(input))
          : Result.fail(new InvalidMatterUrgencyError({ reason: "stale", issues: [] })),
      ),
    );
  });

const portalPath = (source: Source) =>
  Effect.gen(function* () {
    const invalid = new InvalidPortalReviewError({ reason: "scope" });
    if (!source.editable || source.id === undefined || source.values.kind !== "portal")
      return yield* Effect.fail(invalid);
    if (source.values.community_id === undefined) return yield* Effect.fail(invalid);
    return yield* currentPath(sourceType, source.id, invalid);
  });

const stalePortal = () => new InvalidPortalReviewError({ reason: "stale" });

export const readPortalReview = (source: Source) =>
  Effect.gen(function* () {
    const path = yield* portalPath(source);
    const current = yield* readCurrentNote(path);
    return compare(source.frontmatter, current.frontmatter, MATCH_PORTAL)
      ? current.body
      : yield* Effect.fail(stalePortal());
  });

export const reviewPortalSource = (source: Source, reviewedBody: string) =>
  Effect.gen(function* () {
    const path = yield* portalPath(source);
    const day = yield* today;
    return yield* NoteStore.use((store) =>
      store.update(path, (actual, body) =>
        body === reviewedBody && compare(source.frontmatter, actual, MATCH_PORTAL)
          ? Result.succeed({ set: { [PORTAL_MARK]: day } })
          : Result.fail(stalePortal()),
      ),
    );
  });

import { Effect } from "effect";
import { parseHistory } from "../../domain/matters";
import { parseSchemaMarker, type Frontmatter } from "../../domain/notes";
import { NoteStore } from "../notes";
import type { RemovalReference } from "./private-content-decision";

export type TextReferenceScope = {
  readonly communityId: string | undefined;
  readonly matterIds: ReadonlySet<string>;
} & (
  | { readonly kind: "source-text"; readonly sourceId: string }
  | { readonly kind: "history-text"; readonly entryId: string }
);

const copyTypes = new Set([
  "message-draft",
  "message-bundle",
  "owner-information",
  "dispatch",
  "output",
]);
const handoverFocusKeys = ["focus_1_matter_id", "focus_2_matter_id", "focus_3_matter_id"] as const;

const listsId = (list: unknown, id: string): boolean => Array.isArray(list) && list.includes(id);

const listIntersects = (list: unknown, ids: ReadonlySet<string>): boolean =>
  Array.isArray(list) && list.some((id: unknown) => typeof id === "string" && ids.has(id));

const cardReferences = (frontmatter: Frontmatter, sourceId: string): boolean =>
  frontmatter["resolution_source_id"] === sourceId ||
  listsId(frontmatter["context_source_ids"], sourceId) ||
  listsId(frontmatter["recommendation_source_ids"], sourceId);

const handoverReferences = (frontmatter: Frontmatter, scope: TextReferenceScope) =>
  scope.communityId !== undefined &&
  listsId(frontmatter["community_ids"], scope.communityId) &&
  handoverFocusKeys.some((key) => {
    const id = frontmatter[key];
    return typeof id === "string" && scope.matterIds.has(id);
  });

const sourceReference = (type: string, frontmatter: Frontmatter, scope: TextReferenceScope) => {
  if (scope.kind !== "source-text" || frontmatter["community_id"] !== scope.communityId)
    return false;
  if (type === "decision-card") return cardReferences(frontmatter, scope.sourceId);
  const id = frontmatter["id"];
  return type === "matter" && typeof id === "string" && scope.matterIds.has(id);
};

const copyReference = (type: string, frontmatter: Frontmatter, scope: TextReferenceScope) => {
  if (type === "handover") return handoverReferences(frontmatter, scope);
  return (
    copyTypes.has(type) &&
    frontmatter["community_id"] === scope.communityId &&
    listIntersects(frontmatter["matter_ids"], scope.matterIds)
  );
};

const referenceKind = (
  frontmatter: Frontmatter,
  scope: TextReferenceScope,
): RemovalReference["kind"] | undefined => {
  const schema = parseSchemaMarker(frontmatter["schema"]);
  if (schema.kind !== "record") return undefined;
  if (sourceReference(schema.type, frontmatter, scope)) return "reference";
  return copyReference(schema.type, frontmatter, scope) ? "copy" : undefined;
};

/** Find explicit plugin references and outputs in the same matter scope for separate inspection. */
export const textRemovalReferences = (scope: TextReferenceScope, path: string, body: string) =>
  NoteStore.use((store) =>
    Effect.map(store.list, (notes) => {
      const references = notes.flatMap(({ frontmatter, path: notePath }): RemovalReference[] => {
        const kind = referenceKind(frontmatter, scope);
        return kind === undefined ? [] : [{ kind, path: notePath }];
      });
      if (
        scope.kind === "history-text" &&
        parseHistory(body).some(
          (line) => line.kind === "entry" && line.entry.corrects === scope.entryId,
        )
      ) {
        references.push({ kind: "reference", path });
      }
      return references.toSorted((a, b) => a.path.localeCompare(b.path));
    }),
  );

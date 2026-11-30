import { Effect } from "effect";
import {
  parseSourceClassificationHistory,
  sourceType,
  type SourceClassificationEvent,
} from "../../domain/matters";
import { VaultFiles, type Note } from "../notes";
import { CLASSIFICATION_HISTORY, fingerprintSourceDigest } from "./source-classification-proof";

export type OriginalScope = {
  readonly communityId: string;
  readonly path: string;
  readonly digest: string;
};

type Relation = "matched" | "ambiguous" | "other";

const relationTo = (event: SourceClassificationEvent, scope: OriginalScope, note: Note) =>
  Effect.gen(function* (): Effect.fn.Return<Relation, never, VaultFiles> {
    const path = event.path;
    if (event.target !== "original" || path === undefined) return "other";
    if (path === scope.path) return "matched";
    const resolved = yield* VaultFiles.use((files) => files.resolve(path, note.path));
    if (resolved !== undefined && resolved !== scope.path) return "other";
    const source = sourceType.decode(note);
    if (source.kind !== "editable") return "other";
    const fingerprint = yield* fingerprintSourceDigest(
      source,
      { kind: "original", path },
      scope.digest,
    );
    // A fallback link resolution cannot prove whether the old path names a rename or a copy.
    return fingerprint === event.fingerprint ? "ambiguous" : "other";
  });

const encodedPathOccurs = (value: unknown, path: string): boolean => {
  const encoded = JSON.stringify(path);
  const entries: readonly unknown[] = Array.isArray(value) ? value : [value];
  return entries.some((entry) => typeof entry === "string" && entry.includes(encoded));
};

export const originalClassificationReferences = (scope: OriginalScope, note: Note) =>
  Effect.gen(function* () {
    const raw = note.frontmatter[CLASSIFICATION_HISTORY];
    const events = parseSourceClassificationHistory(raw);
    if (events === undefined) {
      return { affected: encodedPathOccurs(raw, scope.path), repairable: false, retained: [] };
    }
    const relations = yield* Effect.forEach(events, (event) => relationTo(event, scope, note));
    const entries: readonly unknown[] = Array.isArray(raw) ? raw : [];
    const affected = relations.some((relation) => relation !== "other");
    return {
      affected,
      repairable: !relations.includes("ambiguous"),
      retained: entries.filter(
        (entry, index): entry is string =>
          typeof entry === "string" && relations[index] !== "matched",
      ),
    };
  });

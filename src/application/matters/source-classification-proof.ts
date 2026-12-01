import { Effect, Equal } from "effect";
import {
  eventsForSourceTarget,
  linkedPath,
  parseSourceClassificationHistory,
  sourceType,
  type SourceClassificationIssue,
  type SourceClassificationTarget,
  type SourceFields,
} from "../../domain/matters";
import type { EditableRecord, Frontmatter } from "../../domain/notes";
import { VaultFiles, noteSnapshot, readCurrentNote, sha256, type NoteStore } from "../notes";
import { InvalidSourceClassificationError } from "./errors";
import type { Source } from "./sources";

type ProofSource = Pick<EditableRecord<SourceFields>, "id" | "path" | "values" | "frontmatter">;
export type LiveClassificationSource = ProofSource & { readonly body: string };

export const CLASSIFICATION_HISTORY = "classification_history";

export const invalidClassification = (
  reason: InvalidSourceClassificationError["reason"],
  issues: readonly SourceClassificationIssue[] = [],
) => new InvalidSourceClassificationError({ reason, issues });

const RELATED_KEYS = [
  "id",
  "schema",
  ...sourceType.keys.filter(
    (key) => key !== CLASSIFICATION_HISTORY && key !== "portal_reviewed_on",
  ),
];

export const sameSourceMetadata = (before: Frontmatter, current: Frontmatter): boolean =>
  RELATED_KEYS.every((key) => Equal.equals(before[key], current[key]));

export const currentClassificationSource = (shown: Source) =>
  Effect.gen(function* () {
    if (!shown.editable || shown.id === undefined || shown.values.community_id === undefined)
      return yield* Effect.fail(invalidClassification("scope"));
    const snapshot = yield* noteSnapshot(sourceType);
    if (snapshot.failure !== undefined) return yield* Effect.fail(snapshot.failure);
    const row = snapshot.byId.get(shown.id);
    if (row?.kind !== "editable") return yield* Effect.fail(invalidClassification("scope"));
    const note = yield* readCurrentNote(row.path);
    const actual = sourceType.decode(note);
    if (actual.kind !== "editable" || !sameSourceMetadata(shown.frontmatter, note.frontmatter))
      return yield* Effect.fail(invalidClassification("stale"));
    const live: LiveClassificationSource = { ...actual, body: note.body };
    return live;
  });

type Original = { readonly path: string; readonly resolved: boolean };

export const classificationOriginals = (source: ProofSource) =>
  VaultFiles.use((files) =>
    Effect.map(
      Effect.forEach(source.values.files ?? [], (entry) =>
        Effect.map(files.resolve(linkedPath(entry), source.path), (path): Original => ({
          path: path ?? linkedPath(entry),
          resolved: path !== undefined,
        })),
      ),
      (items) => [
        ...new Map(
          items.filter(({ path }) => path !== "").map((item) => [item.path, item]),
        ).values(),
      ],
    ),
  );

const UTF8 = new TextEncoder();

/** Bind exact content to the source, its community and matter association, and the chosen target. */
export const fingerprintSourceDigest = (
  source: ProofSource,
  target: SourceClassificationTarget,
  digest: string,
) =>
  sha256(
    UTF8.encode(
      JSON.stringify([
        source.id,
        source.values.community_id,
        (source.values.matter_ids ?? []).toSorted(),
        target.kind,
        target.kind === "original" ? target.path : null,
        digest,
      ]),
    ),
  );

const fingerprintSourceContent = (
  source: ProofSource,
  target: SourceClassificationTarget,
  bytes: Uint8Array,
) => Effect.flatMap(sha256(bytes), (digest) => fingerprintSourceDigest(source, target, digest));

const originalDigest = (path: string) =>
  Effect.gen(function* () {
    const files = yield* VaultFiles;
    const bytes = yield* files.read(path).pipe(Effect.catch(() => Effect.succeed(undefined)));
    return bytes === undefined ? undefined : yield* sha256(bytes);
  });

const boundOriginal = (source: ProofSource, path: string, digest: string | undefined) =>
  digest === undefined
    ? Effect.succeed(undefined)
    : fingerprintSourceDigest(source, { kind: "original", path }, digest);

const originalFingerprint = (source: ProofSource, path: string) =>
  Effect.flatMap(originalDigest(path), (digest) => boundOriginal(source, path, digest));

export const textFingerprint = (source: LiveClassificationSource) =>
  source.body.trim() === ""
    ? Effect.succeed(undefined)
    : fingerprintSourceContent(source, { kind: "text" }, UTF8.encode(source.body));

export const fingerprintOriginal = (source: ProofSource, original: Original | undefined) =>
  original?.resolved === true
    ? originalFingerprint(source, original.path)
    : Effect.succeed(undefined);

export const scopedOriginalFingerprint = (source: ProofSource, canonicalPath: string) =>
  Effect.flatMap(classificationOriginals(source), (originals) =>
    fingerprintOriginal(
      source,
      originals.find(({ path }) => path === canonicalPath),
    ),
  );

type Disclosure = "allowed" | "unreviewed" | "private" | "internal" | "stale";

const reviewedOriginal = (source: ProofSource, path: string) => {
  const history = parseSourceClassificationHistory(source.frontmatter[CLASSIFICATION_HISTORY]);
  if (history === undefined || source.values.community_id === undefined) return "stale";
  const event = eventsForSourceTarget(history, { kind: "original", path }).at(-1);
  if (event?.classification === "private") return "private";
  if (event?.classification === "assessment") return "internal";
  return event?.reviewed === true ? event : "unreviewed";
};

const currentClaim = (source: ProofSource) =>
  readCurrentNote(source.path).pipe(
    Effect.catch(() => Effect.succeed(undefined)),
    Effect.map((current) =>
      current !== undefined &&
      current.path === source.path &&
      sameSourceMetadata(source.frontmatter, current.frontmatter)
        ? current
        : undefined,
    ),
  );

/** Check the original declarations and classifications after an outward operation reads its files. */
export const originalClaimUnchanged = (source: ProofSource) =>
  Effect.map(
    currentClaim(source),
    (current) =>
      current !== undefined &&
      Equal.equals(
        source.frontmatter[CLASSIFICATION_HISTORY],
        current.frontmatter[CLASSIFICATION_HISTORY],
      ),
  );

type DisclosureProof = Exclude<Disclosure, "allowed"> | { readonly digest: string };

/** Only the bytes checked against all live classification metadata can become output evidence. */
export const originalDisclosureProof = (source: ProofSource, canonicalPath: string) =>
  Effect.gen(function* (): Effect.fn.Return<DisclosureProof, never, NoteStore | VaultFiles> {
    const before = reviewedOriginal(source, canonicalPath);
    if (typeof before === "string") return before;
    const originals = yield* classificationOriginals(source);
    if (!originals.some(({ path, resolved }) => resolved && path === canonicalPath)) return "stale";
    const digest = yield* originalDigest(canonicalPath);
    if (digest === undefined) return "stale";
    const fingerprint = yield* fingerprintSourceDigest(
      source,
      { kind: "original", path: canonicalPath },
      digest,
    );
    const current = yield* currentClaim(source);
    if (current === undefined) return "stale";
    const latest = reviewedOriginal({ ...source, frontmatter: current.frontmatter }, canonicalPath);
    if (typeof latest === "string") return latest;
    return fingerprint === before.fingerprint && fingerprint === latest.fingerprint
      ? { digest }
      : "stale";
  });

/** External reuse is allowed only for a current, explicitly reviewed factual original. */
export const originalDisclosure = (source: ProofSource, canonicalPath: string) =>
  Effect.map(originalDisclosureProof(source, canonicalPath), (proof): Disclosure =>
    typeof proof === "string" ? proof : "allowed",
  );

const reviewedText = (frontmatter: Frontmatter) => {
  const history = parseSourceClassificationHistory(frontmatter[CLASSIFICATION_HISTORY]);
  const event =
    history === undefined ? undefined : eventsForSourceTarget(history, { kind: "text" }).at(-1);
  if (
    event?.classification === "assessment" ||
    (event?.classification === "information" && event.reviewed)
  )
    return event;
  return undefined;
};

/** Bind a selected source paragraph to the reviewed state of its complete source text. */
export const reviewedSourceText = (source: LiveClassificationSource) =>
  Effect.gen(function* () {
    const event = reviewedText(source.frontmatter);
    if (event === undefined || source.values.community_id === undefined) return undefined;
    if ((yield* textFingerprint(source)) !== event.fingerprint) return undefined;
    const current = yield* currentClaim(source);
    if (current?.body !== source.body || !Equal.equals(reviewedText(current.frontmatter), event))
      return undefined;
    const proof = JSON.stringify([event.classification, event.at, event.fingerprint]);
    return { classification: event.classification, proof };
  });

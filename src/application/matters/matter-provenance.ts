import { Effect } from "effect";
import { communityType } from "../../domain/communities";
import { contactType, roleEntry } from "../../domain/contacts";
import { matterType, sourceType } from "../../domain/matters";
import type { PartialValues } from "../../domain/notes";
import { noteSnapshot, readOptionalRecord, sha256 } from "../notes";
type RecordRef = { readonly id: string; readonly path: string };

const indices = Effect.all({
  communities: noteSnapshot(communityType),
  contacts: noteSnapshot(contactType),
  matters: noteSnapshot(matterType),
  sources: noteSnapshot(sourceType),
});

type Indices = Effect.Success<typeof indices>;

const readyIndices = Effect.gen(function* () {
  const snapshots = yield* indices;
  for (const snapshot of Object.values(snapshots)) {
    if (snapshot.failure !== undefined) return yield* Effect.fail(snapshot.failure);
    if (!snapshot.ready) return undefined;
  }
  return snapshots;
});

const editable = <Row extends { readonly kind: string }>(
  row: Row | undefined,
): row is Extract<Row, { readonly kind: "editable" }> => row?.kind === "editable";

const liveMatter = (index: Indices["matters"], id: string) => {
  const candidate = index.byId.get(id);
  return editable(candidate)
    ? readOptionalRecord(matterType, candidate)
    : Effect.succeed(undefined);
};

const validatedMatter = (index: Indices, id: string) =>
  Effect.gen(function* () {
    const matter = yield* liveMatter(index.matters, id);
    if (matter === undefined || matter.values.community_id === undefined) return undefined;
    const community = index.communities.byId.get(matter.values.community_id);
    if (!editable(community)) return undefined;
    const current = yield* readOptionalRecord(communityType, community);
    if (current === undefined || current.issues.length > 0) return undefined;
    return { matter, communityId: current.id };
  });

type SupplierValues = PartialValues<typeof contactType.fields>;
const inSupplierRole = ({ roles }: SupplierValues, community: string) =>
  roles?.includes(roleEntry(community, "third_party")) === true;

const liveSupplier = (ref: RecordRef, communityId: string) =>
  Effect.map(readOptionalRecord(contactType, ref), (contact) => {
    if (contact === undefined || !inSupplierRole(contact.values, communityId)) return undefined;
    const { name } = contact.values;
    return name === undefined ? undefined : { value: contact.id, label: name };
  });

const suppliersFor = (index: Indices["contacts"], communityId: string) =>
  Effect.forEach(
    index.notes.filter(editable).filter(({ values }) => inSupplierRole(values, communityId)),
    (ref) => liveSupplier(ref, communityId),
    { concurrency: 4 },
  );

type SourceValues = PartialValues<typeof sourceType.fields>;
const inSourceScope = (values: SourceValues, communityId: string, matterId: string) =>
  values.community_id === communityId && values.matter_ids?.includes(matterId) === true;

const liveSource = (ref: RecordRef, communityId: string, matterId: string) =>
  Effect.map(readOptionalRecord(sourceType, ref), (source) =>
    source !== undefined && inSourceScope(source.values, communityId, matterId)
      ? source
      : undefined,
  );

type ScopedSource = NonNullable<Effect.Success<ReturnType<typeof liveSource>>>;

const sourceMatterIds = (sources: readonly ScopedSource[], matterId: string) =>
  [...new Set(sources.flatMap(({ values }) => values.matter_ids ?? []))].filter(
    (id) => id !== matterId,
  );

const utf8 = new TextEncoder();
const sourceOption = ({ id, path, values, body }: ScopedSource, scope: ReadonlySet<string>) => {
  const { subject, matter_ids: matters, kind, origin, received_on, link, files } = values;
  if (
    subject === undefined ||
    matters === undefined ||
    !matters.every((linkedId) => scope.has(linkedId))
  )
    return Effect.succeed(undefined);
  const evidence = [id, subject, kind, origin, received_on, link, body, files ?? []];
  return Effect.map(sha256(utf8.encode(JSON.stringify(evidence))), (basis) => ({
    value: id,
    label: subject,
    path,
    basis,
  }));
};

const sourcesFor = (index: Indices, communityId: string, matterId: string) =>
  Effect.gen(function* () {
    const scoped = index.sources.notes
      .filter(editable)
      .filter(({ values }) => inSourceScope(values, communityId, matterId));
    const sources = (yield* Effect.forEach(
      scoped,
      (ref) => liveSource(ref, communityId, matterId),
      {
        concurrency: 4,
      },
    )).filter((source) => source !== undefined);
    const matters = yield* Effect.forEach(
      sourceMatterIds(sources, matterId),
      (id) => liveMatter(index.matters, id),
      { concurrency: 4 },
    );
    const sameCommunity = matters.flatMap((note) =>
      note?.values.community_id === communityId ? [note.id] : [],
    );
    const scope = new Set([matterId, ...sameCommunity]);
    const options = yield* Effect.forEach(sources, (source) => sourceOption(source, scope), {
      concurrency: 4,
    });
    return options.filter((option) => option !== undefined);
  });

export const readMatterProvenance = (matterId: string) =>
  Effect.gen(function* () {
    const index = yield* readyIndices;
    if (index === undefined) return undefined;
    const current = yield* validatedMatter(index, matterId);
    if (current === undefined) return undefined;
    const { matter, communityId } = current;
    const provenance = yield* Effect.all({
      suppliers: suppliersFor(index.contacts, communityId),
      sources: sourcesFor(index, communityId, matterId),
    });
    return {
      matter,
      communityId,
      suppliers: provenance.suppliers.filter((option) => option !== undefined),
      sources: provenance.sources,
    };
  });

/** Reuse the anchor's verified community and supplier list for related matters in the same community. */
export const relatedMatterProvenance = (
  anchor: NonNullable<Effect.Success<ReturnType<typeof readMatterProvenance>>>,
  matterIds: ReadonlySet<string>,
) =>
  Effect.gen(function* () {
    const scopes = new Map([[anchor.matter.id, anchor]]);
    const index = yield* readyIndices;
    if (index === undefined) return scopes;
    const ids = [...matterIds].filter((id) => id !== anchor.matter.id);
    yield* Effect.forEach(
      ids,
      (id) =>
        Effect.gen(function* () {
          const matter = yield* liveMatter(index.matters, id);
          if (matter?.values.community_id !== anchor.communityId) return;
          const sources = yield* sourcesFor(index, anchor.communityId, id);
          scopes.set(id, { ...anchor, matter, sources });
        }),
      { concurrency: 4, discard: true },
    );
    return scopes;
  });

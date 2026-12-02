import { Effect } from "effect";
import type { MatterFields, OfferFields } from "../../domain/matters";
import type { Frontmatter, PartialValues } from "../../domain/notes";
import { sha256 } from "../notes";
import { offerScope } from "./offer-scope";
import { liveOffers, withOfferWrites } from "./offer-writes";

type OfferValues = PartialValues<OfferFields>;
type Scope = Effect.Success<ReturnType<typeof offerScope>>;
type LiveOffer = Effect.Success<ReturnType<typeof liveOffers>>[number];
type Supplier = Scope["suppliers"][number];
type Source = Scope["sources"][number];

export type OfferComparisonRow = {
  readonly id: string;
  readonly path: string;
  readonly values: OfferValues;
  readonly supplierLabel?: string;
  readonly sourceLabel?: string;
  readonly sourcePath?: string;
  /** A superseded but proven revision may still be the board's preference. */
  readonly previous: boolean;
  readonly comparable: boolean;
  readonly basis: string;
};

const preferenceFields = ["preferred_offer_id", "preferred_offer_reason", "preferred_offer_basis"];
export const preferenceState = (frontmatter: Frontmatter): readonly unknown[] =>
  preferenceFields.map((key) => frontmatter[key]);

type Preference = {
  readonly id: string;
  readonly reason: string;
  readonly basis: string;
  readonly current: boolean;
};

export type OfferComparison = {
  readonly matterId: string;
  readonly matterLabel: string;
  readonly communityId: string;
  readonly suppliers: readonly Supplier[];
  readonly sources: readonly Source[];
  readonly offers: readonly OfferComparisonRow[];
  readonly preference?: Preference;
  readonly preferenceState: readonly unknown[];
};

const preferenceFor = (
  {
    preferred_offer_id: id,
    preferred_offer_reason: reason,
    preferred_offer_basis: basis,
  }: PartialValues<MatterFields>,
  rows: readonly OfferComparisonRow[],
): Preference | undefined => {
  if (id === undefined || reason === undefined || basis === undefined) return undefined;
  return {
    id,
    reason,
    basis,
    current: rows.some((row) => row.id === id && row.comparable && row.basis === basis),
  };
};

const findSuccessors = (byId: ReadonlyMap<string, LiveOffer>) => {
  const counts = new Map<string, number>();
  for (const { values } of byId.values()) {
    const { supersedes_id: previous, supplier_id: supplier } = values;
    if (
      previous !== undefined &&
      supplier !== undefined &&
      byId.get(previous)?.values.supplier_id === supplier
    )
      counts.set(previous, (counts.get(previous) ?? 0) + 1);
  }
  return counts;
};

const validLineage = (
  note: LiveOffer,
  byId: ReadonlyMap<string, LiveOffer>,
  successors: ReadonlyMap<string, number>,
) => {
  const seen = new Set([note.id]);
  const supplier = note.values.supplier_id;
  let next = note.values.supersedes_id;
  while (next !== undefined) {
    const previous = byId.get(next);
    if (
      previous === undefined ||
      seen.has(next) ||
      successors.get(next) !== 1 ||
      previous.values.supplier_id !== supplier
    )
      return false;
    seen.add(next);
    next = previous.values.supersedes_id;
  }
  return true;
};

const byValue = <T extends { readonly value: string }>(options: readonly T[]) =>
  new Map(options.map((option) => [option.value, option] as const));

const utf8 = new TextEncoder();
const reviewBasis = (note: LiveOffer, supplier: Supplier | undefined, source: Source | undefined) =>
  sha256(
    utf8.encode(
      JSON.stringify([
        note.id,
        note.values,
        note.body,
        supplier?.label,
        source?.label,
        source?.basis,
      ]),
    ),
  );

const offerRows = (scope: Scope, offers: readonly LiveOffer[]) => {
  const suppliers = byValue(scope.suppliers);
  const sources = byValue(scope.sources);
  const byId = new Map(offers.map((offer) => [offer.id, offer] as const));
  const successors = findSuccessors(byId);
  return Effect.forEach(
    offers,
    (note) =>
      Effect.gen(function* () {
        const supplier = suppliers.get(note.values.supplier_id ?? "");
        const source = sources.get(note.values.source_id ?? "");
        return {
          id: note.id,
          path: note.path,
          values: note.values,
          ...(supplier === undefined ? {} : { supplierLabel: supplier.label }),
          ...(source === undefined ? {} : { sourceLabel: source.label, sourcePath: source.path }),
          previous: successors.has(note.id),
          comparable:
            supplier !== undefined &&
            source !== undefined &&
            note.issues.length === 0 &&
            validLineage(note, byId, successors),
          basis: yield* reviewBasis(note, supplier, source),
        } satisfies OfferComparisonRow;
      }),
    { concurrency: 4 },
  );
};

type Pending = Parameters<typeof liveOffers>[1];
export const offerView = (matterId: string, pending: Pending) =>
  Effect.gen(function* () {
    const scope = yield* offerScope(matterId);
    const { matter, communityId, suppliers, sources } = scope;
    const live = yield* liveOffers(scope.offers, pending, { matterId, communityId });
    const rows = yield* offerRows(scope, live);
    const offers = rows.toSorted((a, b) => Number(a.previous) - Number(b.previous));
    const preference = preferenceFor(matter.values, offers);
    const comparison: OfferComparison = {
      matterId,
      matterLabel: matter.values.outcome ?? matterId,
      communityId,
      suppliers,
      sources,
      offers,
      ...(preference === undefined ? {} : { preference }),
      preferenceState: preferenceState(matter.frontmatter),
    };
    return { comparison, matter };
  });

export const readOfferComparison = (matterId: string) =>
  withOfferWrites((pending) =>
    Effect.map(offerView(matterId, pending), ({ comparison }) => comparison),
  );

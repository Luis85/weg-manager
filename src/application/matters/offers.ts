import { Effect, Equal, Result } from "effect";
import {
  matterType,
  offerType,
  offerValues,
  validOfferPreferenceReason,
  validateOffer,
  type OfferInput,
} from "../../domain/matters";
import type { Frontmatter } from "../../domain/notes";
import { NoteStore } from "../notes";
import {
  offerView,
  preferenceState,
  type OfferComparison,
  type OfferComparisonRow,
} from "./offer-comparison";
import { invalidOffer } from "./offer-error";
import { rememberOffer, withOfferWrites, writeOffer } from "./offer-writes";
import { withOriginalRetentionPermit } from "./private-content-decision";

export {
  readOfferComparison,
  type OfferComparison,
  type OfferComparisonRow,
} from "./offer-comparison";
export { offerComparisonRevision, offerComparisonChanges } from "./offer-scope";

const compareMatter = (shown: OfferComparison, current: OfferComparison) =>
  shown.communityId === current.communityId ? Effect.void : Effect.fail(invalidOffer("stale"));

const checkProvenance = (shown: OfferComparison, current: OfferComparison, input: OfferInput) => {
  const sourceId = input.source_id.trim();
  const source = current.sources.find(({ value }) => value === sourceId);
  const supplierId = input.supplier_id.trim();
  if (source === undefined || !current.suppliers.some(({ value }) => value === supplierId))
    return Effect.fail(invalidOffer("scope"));
  const reviewed = shown.sources.find(({ value }) => value === sourceId);
  return reviewed?.basis === source.basis ? Effect.void : Effect.fail(invalidOffer("stale"));
};

const knownOffer = (comparison: OfferComparison, shown: OfferComparisonRow) => {
  const found = comparison.offers.find((offer) => offer.id === shown.id);
  return found?.comparable === true && found.basis === shown.basis
    ? Effect.succeed(found)
    : Effect.fail(invalidOffer("stale"));
};

const validRevision = (previous: OfferComparisonRow, input: OfferInput) =>
  !previous.previous &&
  previous.values.supplier_id === input.supplier_id &&
  previous.values.version !== input.version.trim();

const checkedOffer = (input: OfferInput) =>
  validateOffer(input).length > 0
    ? Effect.fail(invalidOffer("field"))
    : Effect.fromResult(
        Result.mapError(offerType.parse(offerValues(input)), () => invalidOffer("field")),
      );

/** Revisions create independent notes and keep the previous version and preference intact. */
export const createOffer = (
  shown: OfferComparison,
  input: OfferInput,
  predecessor?: OfferComparisonRow,
) =>
  withOriginalRetentionPermit(
    withOfferWrites((pending) =>
      Effect.gen(function* () {
        const { comparison } = yield* offerView(shown.matterId, pending);
        yield* compareMatter(shown, comparison);
        if (predecessor !== undefined) {
          const previous = yield* knownOffer(comparison, predecessor);
          if (!validRevision(previous, input)) return yield* Effect.fail(invalidOffer("revision"));
        }
        yield* checkProvenance(shown, comparison, input);
        const values = yield* checkedOffer({
          ...input,
          community_id: comparison.communityId,
          matter_id: comparison.matterId,
          supersedes_id: predecessor?.id ?? "",
        });
        return yield* writeOffer(values).pipe(
          Effect.tap((note) =>
            Effect.sync(() => rememberOffer(pending, note, comparison.matterId)),
          ),
          Effect.uninterruptible,
        );
      }),
    ),
  );

const canPrefer = (frontmatter: Frontmatter, path: string, shown: OfferComparison) => {
  const decoded = matterType.decode({ frontmatter, path });
  return (
    decoded.kind === "editable" &&
    decoded.id === shown.matterId &&
    decoded.values.community_id === shown.communityId &&
    Equal.equals(preferenceState(frontmatter), shown.preferenceState)
  );
};

/** Compare and swap the single preference on the matter in its actual note write. */
export const preferOffer = (shown: OfferComparison, offer: OfferComparisonRow, reason: string) =>
  withOriginalRetentionPermit(
    withOfferWrites((pending) =>
      Effect.gen(function* () {
        if (!validOfferPreferenceReason(reason)) return yield* Effect.fail(invalidOffer("reason"));
        const { comparison, matter } = yield* offerView(shown.matterId, pending);
        yield* compareMatter(shown, comparison);
        const live = yield* knownOffer(comparison, offer);
        return yield* NoteStore.use((store) =>
          store.update(matter.path, (current) =>
            canPrefer(current, matter.path, shown)
              ? Result.succeed({
                  set: {
                    preferred_offer_id: live.id,
                    preferred_offer_reason: reason.trim(),
                    preferred_offer_basis: live.basis,
                  },
                })
              : Result.fail(invalidOffer("stale")),
          ),
        );
      }),
    ),
  );

import { Effect, Stream } from "effect";
import { communityType } from "../../domain/communities";
import { contactType } from "../../domain/contacts";
import { matterType, offerType, sourceType } from "../../domain/matters";
import type { NoteFields, NoteType } from "../../domain/notes";
import { noteChanges, noteSnapshot } from "../notes";
import { readMatterProvenance } from "./matter-provenance";
import { invalidOffer } from "./offer-error";

export const offerScope = (matterId: string) =>
  Effect.gen(function* () {
    const offers = yield* noteSnapshot(offerType);
    if (offers.failure !== undefined) return yield* Effect.fail(offers.failure);
    if (!offers.ready) return yield* Effect.fail(invalidOffer("scope"));
    const scope = yield* readMatterProvenance(matterId);
    if (scope === undefined) return yield* Effect.fail(invalidOffer("scope"));
    return { ...scope, offers };
  });

const snapshotSignal = <F extends NoteFields>(type: NoteType<F>) =>
  Stream.map(noteChanges(type), () => undefined);

export const offerComparisonRevision = Effect.succeed(0);

export const offerComparisonChanges = Stream.mergeAll(
  [
    snapshotSignal(offerType),
    snapshotSignal(communityType),
    snapshotSignal(contactType),
    snapshotSignal(matterType),
    snapshotSignal(sourceType),
  ],
  { concurrency: 5 },
).pipe(
  Stream.scan(
    () => 0,
    (revision) => revision + 1,
  ),
);

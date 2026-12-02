import { Context, Effect, Layer, Semaphore } from "effect";
import { offerType } from "../../domain/matters";
import { defineRecords, type Note, type NoteSnapshot } from "../notes";
import { currentOfferRecord } from "./offer-scope";

type PendingOffer = { readonly id: string; readonly path: string; readonly matterId: string };
type PendingOffers = Map<string, PendingOffer>;

class OfferWrites extends Context.Service<
  OfferWrites,
  { readonly lock: Semaphore.Semaphore; readonly pending: PendingOffers }
>()("weg-manager/application/OfferWrites") {}

export const offerWritesLayer = Layer.effect(
  OfferWrites,
  Effect.map(Semaphore.make(1), (lock) => ({ lock, pending: new Map<string, PendingOffer>() })),
);

export const withOfferWrites = <A, E, R>(
  work: (pending: PendingOffers) => Effect.Effect<A, E, R>,
) => OfferWrites.use(({ lock, pending }) => lock.withPermit(work(pending)));

const offers = defineRecords({
  type: offerType,
  title: "version",
  fallbackName: (values) => values.matter_id ?? "Angebot",
  log: "offers",
});

export const writeOffer = offers.create;

/** Covers the interval between a successful write and publication in the note index. */
export const rememberOffer = (pending: PendingOffers, note: Note, matterId: string) => {
  const record = offerType.decode(note);
  if (record.kind === "editable")
    pending.set(record.id, { id: record.id, path: note.path, matterId });
};

const current = (
  scope: { readonly matterId: string; readonly communityId: string },
  ref: {
    readonly id: string;
    readonly path: string;
  },
) =>
  Effect.map(currentOfferRecord(offerType, ref), (note) => {
    if (note?.values.matter_id !== scope.matterId || note.values.community_id !== scope.communityId)
      return undefined;
    return note;
  });

export const liveOffers = (
  index: NoteSnapshot<typeof offerType.fields>,
  pending: PendingOffers,
  scope: { readonly matterId: string; readonly communityId: string },
) =>
  Effect.gen(function* () {
    for (const id of pending.keys()) if (index.byId.has(id)) pending.delete(id);
    const indexed = index.notes.flatMap((row) =>
      row.kind === "editable" && row.values.matter_id === scope.matterId ? [row] : [],
    );
    const justCreated = [...pending.values()].filter(({ matterId }) => matterId === scope.matterId);
    const live = yield* Effect.forEach([...indexed, ...justCreated], (ref) => current(scope, ref), {
      concurrency: 4,
    });
    for (const [offset, note] of live.slice(indexed.length).entries()) {
      const ref = justCreated[offset];
      if (ref !== undefined && note === undefined) pending.delete(ref.id);
    }
    return live.filter((note) => note !== undefined);
  });

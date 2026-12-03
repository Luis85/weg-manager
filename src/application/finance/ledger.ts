import { Effect, Stream } from "effect";
import { communityType } from "../../domain/communities";
import { contactType } from "../../domain/contacts";
import { bankTransactionType, costPostingType } from "../../domain/finance";
import { matterType, sourceType } from "../../domain/matters";
import type { NoteFields, NoteType } from "../../domain/notes";
import { readMatterProvenance } from "../matters";
import { noteChanges } from "../notes";
import { invalidLedger } from "./error";
import { projectLedger } from "./projection";
import { scopedRecords, withLedger } from "./storage";

type Pending = Parameters<typeof scopedRecords>[1];
export const liveLedger = (matterId: string, pending: Pending) =>
  Effect.gen(function* () {
    const scope = yield* readMatterProvenance(matterId);
    if (scope === undefined) return yield* Effect.fail(invalidLedger("scope"));
    const [postings, movements] = yield* Effect.all([
      scopedRecords(costPostingType, pending, "paying_community_id", scope.communityId),
      scopedRecords(bankTransactionType, pending, "community_id", scope.communityId),
    ]);
    return yield* projectLedger(scope, postings, movements);
  });
export const readInvoiceLedger = (matterId: string) =>
  withLedger((pending) => liveLedger(matterId, pending));

const signal = <F extends NoteFields>(type: NoteType<F>) =>
  Stream.map(noteChanges(type), () => undefined);
export const invoiceLedgerRevision = Effect.succeed(0);
export const invoiceLedgerChanges = Stream.mergeAll(
  [
    signal(communityType),
    signal(contactType),
    signal(matterType),
    signal(sourceType),
    signal(costPostingType),
    signal(bankTransactionType),
  ],
  { concurrency: 6 },
).pipe(
  Stream.scan(
    () => 0,
    (n) => n + 1,
  ),
);

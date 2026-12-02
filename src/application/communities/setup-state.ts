import { Context, Effect, Layer, Semaphore, Stream, SubscriptionRef } from "effect";
import type { CommunityFieldIssue, CommunityInput } from "../../domain/communities";

export type SetupRow = { readonly key: number; readonly input: CommunityInput };

export type SetupReview = {
  readonly rows: readonly SetupRow[];
  readonly folder: string;
  readonly issues: readonly { readonly key: number; readonly issue: CommunityFieldIssue }[];
  readonly fingerprint: string;
};

/** Raw editor input and review are private to the current plugin load. */
export type SetupDraft = {
  readonly rows: readonly SetupRow[];
  readonly input: CommunityInput;
  readonly entryInput?: CommunityInput;
  readonly editing?: number;
  readonly step: "entry" | "review";
  readonly review?: SetupReview;
  readonly overrides?: Readonly<Record<number, readonly ("short_code" | "color" | "unit_label")[]>>;
};

export type SetupCreated = {
  readonly key: number;
  readonly id: string;
  readonly name: string;
  readonly path: string;
};

export type SavedSetupRow = SetupCreated & { readonly input: CommunityInput };

export class CommunitySetup extends Context.Service<
  CommunitySetup,
  {
    readonly draft: SubscriptionRef.SubscriptionRef<SetupDraft | undefined>;
    readonly created: SubscriptionRef.SubscriptionRef<readonly SavedSetupRow[]>;
    readonly lock: Semaphore.Semaphore;
  }
>()("weg-manager/application/CommunitySetup") {}

export const communitySetupLayer = Layer.effect(
  CommunitySetup,
  Effect.gen(function* () {
    return {
      draft: yield* SubscriptionRef.make<SetupDraft | undefined>(undefined),
      created: yield* SubscriptionRef.make<readonly SavedSetupRow[]>([]),
      lock: yield* Semaphore.make(1),
    };
  }),
);

export const setupDraft = CommunitySetup.use(({ draft }) => SubscriptionRef.get(draft));

export const setupDraftChanges = Stream.unwrap(
  CommunitySetup.useSync(({ draft }) => SubscriptionRef.changes(draft)),
);

export const rememberSetupDraft = (value: SetupDraft) =>
  CommunitySetup.use(({ draft }) => SubscriptionRef.set(draft, value));

export const setupCreated = CommunitySetup.use(({ created }) => SubscriptionRef.get(created));

export const setupCreatedChanges = Stream.unwrap(
  CommunitySetup.useSync(({ created }) => SubscriptionRef.changes(created)),
);

export const clearSetupDraft = () =>
  CommunitySetup.use(({ draft, created, lock }) =>
    lock.withPermit(
      Effect.uninterruptible(
        Effect.andThen(SubscriptionRef.set(draft, undefined), SubscriptionRef.set(created, [])),
      ),
    ),
  );

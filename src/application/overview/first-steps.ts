import { Context, Effect, Layer, Stream, SubscriptionRef } from "effect";
import { selectableIds } from "../../domain/communities";
import { parseRole } from "../../domain/contacts";
import type { Community } from "../communities";
import type { Contact } from "../contacts";
import type { Matter } from "../matters";
import type { RecordList } from "../notes";
import { DeviceStore } from "../shell";

type Lists = {
  readonly communities: RecordList<Community>;
  readonly contacts: RecordList<Contact>;
  readonly matters: RecordList<Matter>;
};

const editableActive = (contact: Contact) =>
  contact.editable && contact.issues.length === 0 && contact.values.inactive !== true;

const managerCommunity = (entry: string) => {
  const role = parseRole(entry);
  return role?.role === "manager" ? [role.community] : [];
};

const activeManagers = (contacts: readonly Contact[], communities: ReadonlySet<string>) =>
  new Set(
    contacts
      .filter(editableActive)
      .flatMap(({ values }) => (values.roles ?? []).flatMap(managerCommunity))
      .filter((community) => communities.has(community)),
  );

/** Counts completed work for the whole vault and chooses the community for the next action. */
export const firstStepsProgress = (lists: Lists, selected: string | undefined) => {
  const ids = selectableIds(lists.communities.records);
  const communities = new Set(ids);
  const community = selected !== undefined && communities.has(selected) ? selected : ids[0];
  if (community === undefined) return undefined;
  const managers = activeManagers(lists.contacts.records, communities);
  return {
    community,
    matterDone: lists.matters.records.some(
      ({ editable, issues, values }) =>
        editable && issues.length === 0 && communities.has(values.community_id ?? ""),
    ),
    managerDone: managers.size > 0,
    selectedManager: managers.has(community),
  };
};

const key = "first-steps-hidden";

class FirstStepsVisibility extends Context.Service<
  FirstStepsVisibility,
  {
    readonly hidden: Effect.Effect<boolean>;
    readonly changes: Stream.Stream<boolean>;
    set(hidden: boolean): Effect.Effect<void>;
  }
>()("weg-manager/application/FirstStepsVisibility") {}

export const firstStepsLayer = Layer.effect(
  FirstStepsVisibility,
  Effect.gen(function* () {
    const device = yield* DeviceStore;
    const stored = yield* device.read(key);
    const visibleState = yield* SubscriptionRef.make(stored === true);
    return FirstStepsVisibility.of({
      hidden: SubscriptionRef.get(visibleState),
      changes: SubscriptionRef.changes(visibleState),
      set: (hidden) =>
        Effect.uninterruptible(
          Effect.andThen(
            device.write(key, hidden ? true : undefined),
            SubscriptionRef.set(visibleState, hidden),
          ),
        ),
    });
  }),
);

export const firstStepsHidden = FirstStepsVisibility.use((state) => state.hidden);
export const firstStepsHiddenChanges = Stream.unwrap(
  FirstStepsVisibility.useSync((state) => state.changes),
);
export const hideFirstSteps = () => FirstStepsVisibility.use((state) => state.set(true));
export const showFirstSteps = FirstStepsVisibility.use((state) => state.set(false));

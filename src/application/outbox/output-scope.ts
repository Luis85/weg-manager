import { Effect, Equal } from "effect";
import { communityType } from "../../domain/communities";
import { contactType, roleEntry } from "../../domain/contacts";
import { matterType } from "../../domain/matters";
import type { EditableRecord, NoteFields, NoteType } from "../../domain/notes";
import type { OutputAttachment, OutputAudience, OutputScope } from "../../domain/outbox";
import { noteSnapshot, type NoteSnapshot } from "../notes";
import { Messages, today } from "../shell";
import { attachmentDisclosure } from "./attachments";
import { InvalidOutputError } from "./errors";
import type { OutputCatalog } from "./i18n/output";
import { readLiveRecord, requireLive } from "./live-records";
import { factualSections, sourceSections } from "./output-sections";

const indices = Effect.all({
  communities: noteSnapshot(communityType),
  contacts: noteSnapshot(contactType),
  matters: noteSnapshot(matterType),
});

type Indices = Effect.Success<typeof indices>;
type Contact = EditableRecord<typeof contactType.fields>;

const invalid = (reason: InvalidOutputError["reason"]) => new InvalidOutputError({ reason });
const missing = () => Effect.succeed(undefined);

const live = <F extends NoteFields>(type: NoteType<F>, index: NoteSnapshot<F>, id: string) =>
  requireLive(type, index, id).pipe(
    Effect.catchTags({
      InvalidMessageBundleError: () => Effect.fail(invalid("scope")),
      NoteNotFoundError: () => Effect.fail(invalid("scope")),
    }),
  );

const communityOf = (index: Indices, anchorId: string) =>
  Effect.gen(function* () {
    const anchor = yield* live(matterType, index.matters, anchorId);
    const communityId = anchor.values.community_id;
    if (communityId === undefined || anchor.values.outcome === undefined)
      return yield* Effect.fail(invalid("scope"));
    const community = yield* live(communityType, index.communities, communityId);
    const communityLabel = community.values.name;
    if (communityLabel === undefined) return yield* Effect.fail(invalid("scope"));
    return { communityId, communityLabel };
  });

type ContactKind = Exclude<OutputAudience["kind"], "owners">;
type RecipientLabels = Pick<OutputCatalog["labels"], OutputAudience["kind"]>;
const contactLabel = (
  contact: Contact,
  communityId: string,
  kind: ContactKind,
  labels: RecipientLabels,
) => {
  const { inactive, roles, name } = contact.values;
  if (inactive === true || contact.issues.some(({ key }) => key === "inactive")) return undefined;
  if (name === undefined || !roles?.includes(roleEntry(communityId, kind))) return undefined;
  return name === labels[kind] ? name : `${labels[kind]} · ${name}`;
};

type Recipient = { readonly audience: OutputAudience; readonly label: string };
const contactKind = (
  contact: Contact,
  communityId: string,
  kind: ContactKind,
  labels: RecipientLabels,
): Recipient[] => {
  const label = contactLabel(contact, communityId, kind, labels);
  return label === undefined ? [] : [{ audience: { kind, contactId: contact.id }, label }];
};

const choicesIn = <F extends NoteFields>(type: NoteType<F>, index: NoteSnapshot<F>) =>
  Effect.gen(function* () {
    if (index.failure !== undefined) return yield* Effect.fail(index.failure);
    const rows = index.notes.filter((row) => row.kind === "editable");
    const liveRows = yield* Effect.forEach(
      rows,
      (row) =>
        readLiveRecord(type, row).pipe(
          Effect.catchTags({
            InvalidMessageBundleError: missing,
            NoteNotFoundError: missing,
            NoteUnreadableError: missing,
          }),
        ),
      { concurrency: 6 },
    );
    return liveRows.filter((row) => row !== undefined);
  });

export const readOutputChoices = (anchorId: string) =>
  Effect.gen(function* () {
    const index = yield* indices;
    const { communityId, communityLabel } = yield* communityOf(index, anchorId);
    const { outbox } = yield* Messages;
    const labels = outbox.output.labels;
    const matters = (yield* choicesIn(matterType, index.matters)).flatMap(({ id, values }) =>
      values.community_id !== communityId || values.outcome === undefined
        ? []
        : [{ id, label: values.outcome }],
    );
    const recipients: Recipient[] = [{ audience: { kind: "owners" }, label: labels.owners }];
    for (const contact of yield* choicesIn(contactType, index.contacts)) {
      recipients.push(
        ...contactKind(contact, communityId, "manager", labels),
        ...contactKind(contact, communityId, "deputy", labels),
      );
    }
    return { communityId, communityLabel, matters, recipients };
  });

const recipientFor = (
  audience: OutputAudience,
  communityId: string,
  index: Indices,
  labels: RecipientLabels,
) =>
  Effect.gen(function* () {
    if (audience.kind === "owners") return labels.owners;
    if (audience.kind !== "manager" && audience.kind !== "deputy")
      return yield* Effect.fail(invalid("scope"));
    const contact = yield* live(contactType, index.contacts, audience.contactId);
    const label = contactLabel(contact, communityId, audience.kind, labels);
    return label === undefined ? yield* Effect.fail(invalid("scope")) : label;
  });

const selectedMatters = (ids: readonly string[], communityId: string, index: Indices) =>
  Effect.forEach(ids, (id) =>
    Effect.flatMap(live(matterType, index.matters, id), (matter) =>
      matter.values.community_id === communityId && matter.values.outcome !== undefined
        ? Effect.succeed(matter)
        : Effect.fail(invalid("scope")),
    ),
  );

const eligibleAttachments = (communityId: string, matterIds: readonly string[], index: Indices) =>
  Effect.map(attachmentDisclosure(communityId, matterIds, index.matters), (files) =>
    files.flatMap(({ path, name, proof, disclosure }): OutputAttachment[] =>
      disclosure === undefined && proof !== undefined ? [{ path, name, proof }] : [],
    ),
  );

export const readOutputOptions = (scope: OutputScope) =>
  Effect.gen(function* () {
    const { anchorId, audience, matterIds } = scope;
    if (!matterIds.includes(anchorId) || new Set(matterIds).size !== matterIds.length)
      return yield* Effect.fail(invalid("selection"));
    const index = yield* indices;
    const { communityId, communityLabel } = yield* communityOf(index, anchorId);
    const t = yield* Messages;
    const labels = t.outbox.output.labels;
    const recipientLabel = yield* recipientFor(audience, communityId, index, labels);
    const matters = yield* selectedMatters(matterIds, communityId, index);
    const attachments = yield* eligibleAttachments(communityId, matterIds, index);
    const sources = yield* sourceSections(communityId, audience, matters, index.matters, labels);
    const current = yield* selectedMatters(matterIds, communityId, index);
    const community = yield* live(communityType, index.communities, communityId);
    const after = yield* recipientFor(audience, communityId, index, labels);
    if (
      !Equal.equals(
        current.map(({ values }) => values),
        matters.map(({ values }) => values),
      ) ||
      community.values.name !== communityLabel ||
      after !== recipientLabel
    )
      return yield* Effect.fail(invalid("stale"));
    const sections = [
      ...matters.flatMap((matter) => factualSections(matter, labels, t.matters.statuses)),
      ...sources,
    ];
    return {
      communityId,
      communityLabel,
      recipientLabel,
      asOf: yield* today,
      sections,
      attachments,
    };
  });

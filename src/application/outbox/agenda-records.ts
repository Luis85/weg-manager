import { Effect } from "effect";
import { communityType } from "../../domain/communities";
import { matterType, sourceType } from "../../domain/matters";
import type { NoteFields, NoteType } from "../../domain/notes";
import { DECISION_OPTION_SLOTS, decisionCardType } from "../../domain/week";
import { noteSnapshot, readCurrentNote, sha256, type NoteSnapshot } from "../notes";
import { indexed } from "./live-records";
import { invalidOutput } from "./output-preview";

const snapshots = Effect.all({
  communities: noteSnapshot(communityType),
  cards: noteSnapshot(decisionCardType),
  cases: noteSnapshot(matterType),
});

type Snapshots = Effect.Success<typeof snapshots>;
const unavailable = () => Effect.succeed(undefined);

const readIndexed = <F extends NoteFields>(type: NoteType<F>, index: NoteSnapshot<F>, id: string) =>
  Effect.gen(function* () {
    if (index.failure !== undefined) return yield* Effect.fail(index.failure);
    const ref = indexed(index, id);
    if (ref === undefined) return undefined;
    const note = yield* readCurrentNote(ref.path).pipe(
      Effect.catchTags({ NoteNotFoundError: unavailable, NoteUnreadableError: unavailable }),
    );
    if (note === undefined) return undefined;
    const decoded = type.decode(note);
    return decoded.kind === "editable" && decoded.id === id ? { decoded, note } : undefined;
  });

const agendaScope = (communityId: string) =>
  Effect.gen(function* () {
    const index = yield* snapshots;
    if (index.cards.failure !== undefined) return yield* Effect.fail(index.cards.failure);
    const community = yield* readIndexed(communityType, index.communities, communityId);
    const communityLabel = community?.decoded.values.name;
    if (communityLabel === undefined) return yield* Effect.fail(invalidOutput("scope"));
    return { index, communityId, communityLabel };
  });

const caseScopeMatches = (matterIds: readonly string[], communityId: string, index: Snapshots) =>
  Effect.map(
    Effect.forEach(matterIds, (id) => readIndexed(matterType, index.cases, id)),
    (cases) => cases.every((entry) => entry?.decoded.values.community_id === communityId),
  );

const liveCard = (id: string, communityId: string, index: Snapshots) =>
  Effect.gen(function* () {
    const card = yield* readIndexed(decisionCardType, index.cards, id);
    if (card === undefined) return undefined;
    const { community_id, matter_ids, title, status } = card.decoded.values;
    if (community_id !== communityId || matter_ids === undefined || title === undefined)
      return undefined;
    if (status !== "open" && status !== "deferred") return undefined;
    if (!(yield* caseScopeMatches(matter_ids, communityId, index))) return undefined;
    return { ...card, id, title, matterIds: matter_ids };
  });

type Card = NonNullable<Effect.Success<ReturnType<typeof liveCard>>>;

export const readAgendaChoices = (communityId: string) =>
  Effect.gen(function* () {
    const { communityLabel, index } = yield* agendaScope(communityId);
    const rows = yield* Effect.forEach(
      [...index.cards.byId.keys()],
      (id) => liveCard(id, communityId, index),
      { concurrency: 6 },
    );
    const cards = rows.flatMap((card) =>
      card === undefined ? [] : [{ id: card.id, title: card.title }],
    );
    return { communityLabel, cards };
  });

const utf8 = new TextEncoder();
const fingerprint = (value: unknown) => sha256(utf8.encode(JSON.stringify(value)));

const evidence = (
  ids: readonly string[],
  card: Card,
  communityId: string,
  index: Snapshots,
  sources: NoteSnapshot<typeof sourceType.fields>,
) =>
  Effect.forEach(ids, (id) =>
    Effect.gen(function* () {
      const source = yield* readIndexed(sourceType, sources, id);
      if (source === undefined) return undefined;
      const { community_id, matter_ids, subject, kind } = source.decoded.values;
      if (community_id !== communityId || subject === undefined || kind === undefined)
        return undefined;
      if (!matter_ids?.some((matterId) => card.matterIds.includes(matterId))) return undefined;
      if (!(yield* caseScopeMatches(matter_ids, communityId, index))) return undefined;
      const { path } = source.note;
      return { id, path, subject, basis: yield* fingerprint(source.note) };
    }),
  );

const agendaItem = (
  card: Card,
  communityId: string,
  index: Snapshots,
  sources: NoteSnapshot<typeof sourceType.fields>,
) =>
  Effect.gen(function* () {
    const values = card.decoded.values;
    const options = DECISION_OPTION_SLOTS.flatMap((slot) => {
      const label = values[slot.label];
      if (label === undefined) return [];
      return [
        {
          id: slot.id,
          label,
          detail: values[slot.detail],
          consequences: values[slot.consequences],
        },
      ];
    });
    return {
      title: card.title,
      basis: yield* fingerprint(card.note),
      context: values.context,
      uncertainty: values.uncertainty,
      options,
      recommendation: options.find(({ id }) => id === values.recommendation)?.label,
      recommendationDraft: values.draft,
      resolutionDraft: values.resolution_draft,
      contextSources: yield* evidence(
        values.context_source_ids ?? [],
        card,
        communityId,
        index,
        sources,
      ),
      recommendationSources: yield* evidence(
        values.recommendation_source_ids ?? [],
        card,
        communityId,
        index,
        sources,
      ),
      resolutionEvidence: yield* evidence(
        values.resolution_source_id === undefined ? [] : [values.resolution_source_id],
        card,
        communityId,
        index,
        sources,
      ),
    };
  });

export type AgendaItem = Effect.Success<ReturnType<typeof agendaItem>>;

export const readAgendaItems = (communityId: string, cardIds: readonly string[]) =>
  Effect.gen(function* () {
    const { communityLabel, index } = yield* agendaScope(communityId);
    const sources = yield* noteSnapshot(sourceType);
    const items = yield* Effect.forEach(cardIds, (id) =>
      Effect.gen(function* () {
        const card = yield* liveCard(id, communityId, index);
        if (card === undefined) return yield* Effect.fail(invalidOutput("selection"));
        return yield* agendaItem(card, communityId, index, sources);
      }),
    );
    return { communityLabel, items };
  });

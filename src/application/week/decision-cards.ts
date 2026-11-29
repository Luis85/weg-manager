import { Context, Effect, Equal, Layer, Result, Semaphore, Stream } from "effect";
import { matterType, sourceType } from "../../domain/matters";
import { editedValues, formInput, type FormDraft, type FrontmatterPatch } from "../../domain/notes";
import {
  decisionCardType,
  decisionCardValues,
  validateDecisionCard,
  type DecisionCardFields,
  type DecisionCardInput,
  type DecisionCardIssue,
} from "../../domain/week";
import type { Matter } from "../matters";
import { defineRecords, noteSnapshot, NoteStore, type Note, type RecordRow } from "../notes";
import {
  DecisionCardAssociationError,
  DecisionCardChangedError,
  DecisionCardDuplicateError,
  DecisionCardUnavailableError,
  InvalidDecisionCardError,
} from "./errors";

import { actionState, guardAction, guardMerged, lockedOptionIssues } from "./decision-card-guards";

export type DecisionCard = RecordRow<DecisionCardFields, DecisionCardIssue>;

const cards = defineRecords({
  type: decisionCardType,
  title: "title",
  fallbackName: (values) => values.matter_ids?.[0] ?? "Entscheidungskarte",
  log: "decision-cards",
  issue: (issue) => issue as DecisionCardIssue,
});

export const decisionCardList = cards.list;
export const decisionCardListChanges = cards.changes;

/** New drafts cannot include a choice, confirmation date or scheduled review. */
const NEW_CARD_STATE = {
  status: "open",
  choice: "",
  note: "",
  decided_at: "",
  review_on: "",
  confirmation_revision: undefined,
};

type PendingCard = {
  readonly row: DecisionCard;
  readonly previous: readonly DecisionCard[];
  readonly wasIndexed: boolean;
};

type PendingCards = Map<string, PendingCard>;

const sameVersion = (a: DecisionCard, b: DecisionCard): boolean =>
  a.path === b.path && Equal.equals(a.frontmatter, b.frontmatter);

/** Keep the just-written row until the index advances beyond an earlier known version. */
const reconcile = (pending: PendingCards, records: readonly DecisionCard[]): void => {
  for (const [matterId, entry] of pending) {
    const indexed = records.find((row) => row.id === entry.row.id);
    const advanced =
      indexed === undefined
        ? entry.wasIndexed
        : !indexed.editable ||
          sameVersion(indexed, entry.row) ||
          !entry.previous.some((previous) => sameVersion(previous, indexed));
    if (advanced) pending.delete(matterId);
  }
};

class DecisionCardWrites extends Context.Service<
  DecisionCardWrites,
  {
    readonly lock: Semaphore.Semaphore;
    readonly pending: PendingCards;
    readonly preparedNotes: Map<string, Note>;
  }
>()("weg-manager/application/DecisionCardWrites") {}

export const decisionCardWritesLayer = Layer.effect(
  DecisionCardWrites,
  Effect.gen(function* () {
    const lock = yield* Semaphore.make(1);
    const pending: PendingCards = new Map();
    yield* Effect.forkScoped(
      Stream.runForEach(cards.changes, (list) =>
        Effect.sync(() => {
          if (list.ready && list.failure === undefined) reconcile(pending, list.records);
        }),
      ),
    );
    return { lock, pending, preparedNotes: new Map<string, Note>() };
  }),
);

export const decisionCardInitial = (matter: Matter): Partial<DecisionCardInput> => ({
  community_id: matter.values.community_id ?? "",
  matter_ids: matter.id === undefined ? [] : [matter.id],
  title: matter.values.outcome ?? matter.fileName,
  context: [matter.values.topic, matter.values.outcome].filter(Boolean).join("\n"),
  draft: matter.values.next_step ?? "",
  status: "open",
});

const includesMatter = (row: DecisionCard, matterId: string): boolean => {
  // This also finds newer schemas and scalar references left by manual edits.
  const refs = row.frontmatter["matter_ids"];
  return refs === matterId || (Array.isArray(refs) && refs.includes(matterId));
};

/** The file can be moved or deleted before the index has ever seen a recent write. */
const checkPendingPath = (matterId: string, pending: PendingCards, row: DecisionCard) =>
  Effect.gen(function* () {
    const store = yield* NoteStore;
    const present = yield* Effect.catchTag(store.read(row.path), "NoteNotFoundError", () =>
      Effect.succeed(undefined),
    );
    if (present !== undefined) return row;
    const moved = (yield* store.list).filter((note) => note.frontmatter["id"] === row.id);
    if (moved.length > 1) return yield* Effect.fail(new DecisionCardDuplicateError());
    const note = moved[0];
    if (note === undefined) {
      pending.delete(matterId);
      return undefined;
    }
    remember(pending, matterId, { ...note, frontmatter: row.frontmatter });
    return pending.get(matterId)?.row;
  });

const indexedCards = Effect.gen(function* () {
  const list = yield* cards.list;
  if (list.failure !== undefined) return yield* Effect.fail(list.failure);
  if (!list.ready) return yield* Effect.fail(new DecisionCardUnavailableError());
  return list.records;
});

const find = (matterId: string, pending: PendingCards, records: readonly DecisionCard[]) =>
  Effect.gen(function* () {
    reconcile(pending, records);
    const matches = records.filter((card) => includesMatter(card, matterId));
    const indexed = matches[0];
    const fresh = pending.get(matterId)?.row;
    if (
      matches.length > 1 ||
      (indexed !== undefined && fresh !== undefined && indexed.id !== fresh.id)
    ) {
      return yield* Effect.fail(new DecisionCardDuplicateError());
    }
    if (indexed !== undefined || fresh === undefined) return fresh ?? indexed;
    return yield* checkPendingPath(matterId, pending, fresh);
  });

export const findDecisionCard = (matterId: string) =>
  DecisionCardWrites.use(({ lock, pending }) =>
    lock.withPermit(
      Effect.gen(function* () {
        const card = yield* find(matterId, pending, yield* indexedCards);
        if (card === undefined) return undefined;
        const matter = (yield* noteSnapshot(matterType)).byId.get(matterId);
        if (
          matter?.kind !== "editable" ||
          matter.values.community_id === undefined ||
          card.frontmatter["community_id"] !== matter.values.community_id
        )
          return yield* Effect.fail(new DecisionCardAssociationError());
        return card;
      }),
    ),
  );

/** NoteStore returns the saved frontmatter even while the index holds an earlier version. */
const remember = (
  pending: PendingCards,
  matterId: string,
  note: Note,
  indexed?: DecisionCard,
): void => {
  const decoded = decisionCardType.decode(note);
  if (decoded.kind !== "editable") return;
  const {
    records: [row],
  } = cards.toList({ notes: [decoded], ready: true, failure: undefined });
  if (row === undefined) return;
  const entry = pending.get(matterId);
  const previous = [...(entry?.previous ?? []), entry?.row, indexed];
  pending.set(matterId, {
    row,
    previous: previous.filter((record): record is DecisionCard => record !== undefined),
    wasIndexed: indexed !== undefined || entry?.wasIndexed === true,
  });
};

const checked = (input: DecisionCardInput, draft: FormDraft<DecisionCardFields>) => {
  const issues = validateDecisionCard(input);
  if (issues.length > 0) return Effect.fail(new InvalidDecisionCardError({ issues }));
  const values = decisionCardType.parse(draft);
  return Result.isSuccess(values)
    ? Effect.succeed(values.success)
    : Effect.die(new Error("Decision card validation passed invalid field values."));
};

const invalidLink = (key: DecisionCardIssue["key"]) =>
  new InvalidDecisionCardError({ issues: [{ key, code: "decision.reference-unavailable" }] });

const SOURCE_KEYS = [
  "context_source_ids",
  "recommendation_source_ids",
  "resolution_source_id",
] as const;

/** Rejects newly selected sources outside the card's matters or community. */
const checkSources = (input: DecisionCardInput, before?: DecisionCardInput) =>
  Effect.gen(function* () {
    const { byId } = yield* noteSnapshot(sourceType);
    const issues = SOURCE_KEYS.flatMap((key) => {
      const value = input[key];
      const old = before?.[key];
      const ids = typeof value === "string" ? [value] : value;
      const kept = typeof old === "string" ? [old] : (old ?? []);
      const unavailable = ids.some((id) => {
        if (id === "" || kept.includes(id)) return false;
        const source = byId.get(id);
        return (
          source?.kind !== "editable" ||
          source.values.community_id !== input.community_id ||
          !source.values.matter_ids?.some((matterId) => input.matter_ids.includes(matterId))
        );
      });
      return unavailable ? [{ key, code: "decision.reference-unavailable" } as const] : [];
    });
    if (issues.length > 0) return yield* Effect.fail(new InvalidDecisionCardError({ issues }));
  });

export const createDecisionCard = (input: DecisionCardInput) =>
  DecisionCardWrites.use(({ lock, pending }) =>
    lock.withPermit(
      Effect.gen(function* () {
        const draft = { ...input, ...NEW_CARD_STATE };
        const values = yield* checked(draft, decisionCardValues(draft));
        const [matterId] = values.matter_ids;
        if (matterId === undefined || values.matter_ids.length !== 1) {
          return yield* Effect.fail(invalidLink("matter_ids"));
        }
        const matter = (yield* noteSnapshot(matterType)).byId.get(matterId);
        if (matter?.kind !== "editable" || matter.values.community_id !== values.community_id) {
          return yield* Effect.fail(invalidLink("matter_ids"));
        }
        if ((yield* find(matterId, pending, yield* indexedCards)) !== undefined) {
          return yield* Effect.fail(new DecisionCardDuplicateError());
        }
        yield* checkSources(formInput(decisionCardType, values));
        return yield* Effect.uninterruptible(
          Effect.tap(cards.create(values), (note) =>
            Effect.sync(() => remember(pending, matterId, note)),
          ),
        );
      }),
    ),
  );

const requireAssociatedMatters = (card: Pick<DecisionCardInput, "community_id" | "matter_ids">) =>
  Effect.flatMap(noteSnapshot(matterType), ({ byId }) => {
    const unavailable = card.matter_ids.some((id) => {
      const matter = byId.get(id);
      return matter?.kind !== "editable" || matter.values.community_id !== card.community_id;
    });
    return unavailable ? Effect.fail(new DecisionCardAssociationError()) : Effect.void;
  });

const rememberAll = (
  pending: PendingCards,
  matterIds: readonly string[],
  note: Note,
  indexed: DecisionCard | undefined,
): void => {
  for (const matterId of matterIds) remember(pending, matterId, note, indexed);
};

export const updateDecisionCard = (card: DecisionCard, input: DecisionCardInput) =>
  DecisionCardWrites.use(({ lock, pending }) =>
    lock.withPermit(
      Effect.gen(function* () {
        const before = formInput(decisionCardType, card.frontmatter);
        const fixed = {
          ...input,
          community_id: before.community_id,
          matter_ids: before.matter_ids,
          ...actionState(before),
        };
        const lockedIssues = lockedOptionIssues(before, fixed);
        if (lockedIssues.length > 0) {
          return yield* Effect.fail(new InvalidDecisionCardError({ issues: lockedIssues }));
        }
        const edited = editedValues(
          decisionCardType,
          fixed,
          decisionCardValues(fixed),
          card.frontmatter,
        );
        const values = yield* checked(fixed, edited);
        yield* requireAssociatedMatters(before);
        yield* checkSources(formInput(decisionCardType, values), before);
        const records = yield* indexedCards;
        reconcile(pending, records);
        const indexed = records.find((row) => row.id === card.id);
        const recent = before.matter_ids
          .map((matterId) => pending.get(matterId)?.row)
          .find((row) => row?.id === card.id);
        const options = { guard: guardMerged(before), recentlyWrittenPath: recent?.path };
        return yield* Effect.uninterruptible(
          Effect.tap(cards.update(card, values, options), (note) =>
            Effect.sync(() => rememberAll(pending, values.matter_ids, note, indexed)),
          ),
        );
      }),
    ),
  );

const findActionCard = (
  card: DecisionCard,
  matterIds: readonly string[],
  pending: PendingCards,
  records: readonly DecisionCard[],
) =>
  Effect.gen(function* () {
    const matches = yield* Effect.forEach(matterIds, (id) => find(id, pending, records));
    const [found] = matches;
    if (
      !card.editable ||
      found === undefined ||
      matches.some((row) => row?.id !== card.id || row?.editable !== true)
    ) {
      return yield* Effect.fail(new DecisionCardChangedError());
    }
    return found;
  });

type LockedDecisionCard = {
  readonly path: string;
  readonly remember: (note: Note) => void;
  readonly preparedNotes: Map<string, Note>;
};

/** Shares one permit and association check across decision actions and follow-up writes. */
export const withDecisionCardWrite = <A, E, R>(
  card: DecisionCard,
  use: (locked: LockedDecisionCard) => Effect.Effect<A, E, R>,
) =>
  DecisionCardWrites.use(({ lock, pending, preparedNotes }) =>
    lock.withPermit(
      Effect.gen(function* () {
        const { community_id, matter_ids } = card.values;
        if (community_id === undefined || matter_ids === undefined || matter_ids.length === 0) {
          return yield* Effect.fail(new DecisionCardAssociationError());
        }
        yield* requireAssociatedMatters({ community_id, matter_ids });
        const records = yield* indexedCards;
        const found = yield* findActionCard(card, matter_ids, pending, records);
        const indexed = records.find((row) => row.id === card.id);
        return yield* use({
          path: found.path,
          preparedNotes,
          remember: (note) => rememberAll(pending, matter_ids, note, indexed),
        });
      }),
    ),
  );

/** Writes action metadata with the same lock and latest known path as a content edit. */
export const writeDecisionCardAction = (
  card: DecisionCard,
  patch: FrontmatterPatch,
  selectedFields: readonly string[] = [],
) =>
  withDecisionCardWrite(card, ({ path, remember: rememberWritten }) =>
    NoteStore.use((store) =>
      Effect.uninterruptible(
        Effect.tap(
          store.update(path, guardAction(card.frontmatter, patch, selectedFields)),
          (note) => Effect.sync(() => rememberWritten(note)),
        ),
      ),
    ),
  );

/** Keeps confirmed card revisions stable while an outbox bundle is checked and saved. */
export const withDecisionCardPermit = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  DecisionCardWrites.use(({ lock }) => lock.withPermit(effect));

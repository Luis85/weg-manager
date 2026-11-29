import { Effect, Result } from "effect";
import { contactType } from "../../domain/contacts";
import { TEXT_MAX_LENGTH, todoType } from "../../domain/matters";
import {
  canReceiveDecisionDraft,
  decisionOptionFields,
  messageDraftType,
  validateDecisionChoice,
  validateFollowUpMessage,
} from "../../domain/week";
import { createFollowUpTodo } from "../matters";
import { defineRecords, noteSnapshot, NoteStore, type Note } from "../notes";
import { guardAction } from "./decision-card-guards";
import { withDecisionCardWrite, type DecisionCard } from "./decision-cards";
import { InvalidDecisionFollowUpError } from "./errors";
import { ensureFollowUpNote } from "./follow-up-notes";

type MessagePreparation = {
  readonly recipientId: string;
  readonly body: string;
};

type FollowUpPreparation = {
  readonly card: DecisionCard;
  readonly message?: MessagePreparation | undefined;
};

const drafts = defineRecords({
  type: messageDraftType,
  title: "title",
  fallbackName: (values) => values.decision_card_id,
  log: "message-drafts",
});

export const messageDraftList = drafts.list;
export const messageDraftListChanges = drafts.changes;

const invalid = (reason: InvalidDecisionFollowUpError["reason"]) =>
  new InvalidDecisionFollowUpError({ reason });

const optionText = (card: DecisionCard, key?: ReturnType<typeof decisionOptionFields>[number]) =>
  key === undefined ? undefined : card.values[key]?.trim();

const previewOf = (card: DecisionCard) => {
  const { choice, status, decided_at, recommendation, draft, note } = card.values;
  if (status !== "decided" || decided_at === undefined || choice === undefined) return undefined;
  if (validateDecisionChoice(card.values, choice) !== undefined) return undefined;
  const [labelKey, detailKey] = decisionOptionFields(choice);
  const label = optionText(card, labelKey);
  if (label === undefined) return undefined;
  const detail = optionText(card, detailKey);
  const recommendedDraft = recommendation === choice ? draft?.trim() : undefined;
  return {
    todoTitle: label.replace(/\s+/g, " ").slice(0, TEXT_MAX_LENGTH).trimEnd(),
    internalContext: note,
    messageBody: recommendedDraft || detail || "",
  };
};

/** The preview always follows the actually confirmed option. Context stays an internal field. */
export const decisionFollowUpPreview = previewOf;

const confirmedOrigin = (card: DecisionCard) => {
  const { community_id, matter_ids, decided_at, choice, confirmation_revision } = card.values;
  if (card.id === undefined || community_id === undefined || matter_ids?.[0] === undefined) {
    return undefined;
  }
  if (decided_at === undefined || choice === undefined) return undefined;
  return {
    community_id,
    matter_ids,
    decision_card_id: card.id,
    decision_confirmed_at: decided_at,
    decision_choice: choice,
    decision_revision: confirmation_revision ?? 0,
  };
};

const checkRecipient = (message: MessagePreparation, community: string) =>
  Effect.gen(function* () {
    const issues = validateFollowUpMessage(message.recipientId, message.body);
    const issue = issues.recipientId ?? issues.body;
    if (issue !== undefined) return yield* Effect.fail(invalid(issue));
    const { byId } = yield* noteSnapshot(contactType);
    const recipient = byId.get(message.recipientId);
    if (recipient?.kind !== "editable") return yield* Effect.fail(invalid("recipient"));

    // Review the role in the actual current note, even when the metadata cache is behind.
    yield* NoteStore.use((store) =>
      store.update(recipient.path, (current) => {
        const decoded = contactType.decode({ path: recipient.path, frontmatter: current });
        return decoded.kind === "editable" &&
          decoded.id === message.recipientId &&
          canReceiveDecisionDraft(decoded.values, community)
          ? Result.succeed({})
          : Result.fail(invalid("recipient"));
      }),
    );
  });

type Preview = NonNullable<ReturnType<typeof previewOf>>;
type Origin = NonNullable<ReturnType<typeof confirmedOrigin>>;
type Pending = Map<string, Note>;

const prepareTodo = (preview: Preview, { matter_ids, ...origin }: Origin, pending: Pending) =>
  Effect.gen(function* () {
    const state = todoType.parse({
      ...origin,
      title: preview.todoTitle,
      matter_id: matter_ids.length === 1 ? matter_ids[0] : undefined,
      decision_context: preview.internalContext,
      responsible: "board",
      status: "open",
    });
    if (Result.isFailure(state)) return yield* Effect.fail(invalid("confirmation"));
    return yield* ensureFollowUpNote(
      { schema: "weg-manager.todo/v1", ...state.success },
      pending,
      createFollowUpTodo(state.success),
    );
  });

const prepareMessage = (
  preview: Preview,
  origin: Origin,
  pending: Pending,
  message: MessagePreparation,
) =>
  Effect.gen(function* () {
    const state = messageDraftType.parse({
      ...origin,
      title: preview.todoTitle,
      recipient_ids: [message.recipientId],
    });
    if (Result.isFailure(state)) return yield* Effect.fail(invalid("message"));
    return yield* ensureFollowUpNote(
      { schema: "weg-manager.message-draft/v1", ...state.success },
      pending,
      drafts.create(state.success, message.body.trim() + "\n"),
    );
  });

const prepareOne = ({ card, message }: FollowUpPreparation) =>
  withDecisionCardWrite(card, ({ path, preparedNotes }) =>
    Effect.gen(function* () {
      const preview = previewOf(card);
      const origin = confirmedOrigin(card);
      if (preview === undefined || origin === undefined) {
        return yield* Effect.fail(invalid("confirmation"));
      }
      const store = yield* NoteStore;
      const fields = [...decisionOptionFields(card.values.choice), "recommendation", "draft"];
      yield* store.update(path, guardAction(card.frontmatter, {}, fields));

      if (message !== undefined) yield* checkRecipient(message, origin.community_id);
      const todo = yield* prepareTodo(preview, origin, preparedNotes);
      if (message === undefined) return { outcome: "prepared", todo, message: undefined } as const;
      return yield* Effect.match(prepareMessage(preview, origin, preparedNotes, message), {
        onSuccess: (draft) => ({ outcome: "prepared", todo, message: draft }) as const,
        onFailure: (error) => ({ outcome: "partial", todo, error }) as const,
      });
    }),
  );

/** Prepare each selected confirmed card independently. A retried draft reuses the same task. */
export const prepareDecisionFollowUps = (entries: readonly FollowUpPreparation[]) =>
  Effect.forEach(entries, (entry) =>
    Effect.match(prepareOne(entry), {
      onSuccess: (value) => ({ id: entry.card.id, ...value }),
      onFailure: (error) => ({ id: entry.card.id, outcome: "failed", error }) as const,
    }),
  );

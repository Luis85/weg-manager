<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from "vue";
import type { Matter, Source } from "../../../application/matters";
import type { RecordList } from "../../../application/notes";
import {
  findDecisionCard,
  type DecisionCard as StoredDecisionCard,
} from "../../../application/week";
import type { CalendarDay } from "../../../domain/shell";
import type { Candidate, Selection, SelectionReason } from "../../../domain/week";
import { matterType } from "../../../domain/matters";
import { cardKey, useRecordScreen } from "../../notes";
import { ErrorNotice, WeekHint, useMessages, useQuery } from "../../shell";
import { useDecisionBatch } from "../use-decision-batch";
import { useFollowUpBatch, type FollowUpApproval } from "../use-follow-up-batch";
import DecisionBatch from "./DecisionBatch.vue";
import DecisionCard from "./DecisionCard.vue";
import DecisionCardSheet from "./DecisionCardSheet.vue";
import DecisionFollowUpBatch from "./DecisionFollowUpBatch.vue";
import DecisionHistory from "./DecisionHistory.vue";

/**
 * The decisions of the week (PBI-14): the budget, the regular cards chosen over all communities
 * with their reason, the urgent ones on top of the budget, all shown, and the backlog folded away.
 * Each card names its matter, its outcome and its next step.
 */
const props = defineProps<{
  selection: Selection;
  labels: ReadonlyMap<string, string>;
  outcomes: ReadonlyMap<string, string>;
  steps: ReadonlyMap<string, string>;
  matters: RecordList<Matter>;
  sources: readonly Source[];
  cards: readonly StoredDecisionCard[];
  today: CalendarDay;
  defaultReviewOn: CalendarDay;
}>();
const week = useMessages().week;
const t = week.decisions;

const root = shallowRef<HTMLElement>();
const heading = useTemplateRef<HTMLElement>("heading");
const preview = shallowRef<StoredDecisionCard>();
const lookup = useQuery(findDecisionCard);
const batch = useDecisionBatch();
const followUp = useFollowUpBatch();
const actionDirty = shallowRef(false);
const draftVersion = shallowRef(0);
const draftMissing = shallowRef(false);
const screen = useRecordScreen({
  type: matterType,
  list: () => props.matters,
  root: () => root.value,
  additionalDirty: () => actionDirty.value,
});
const matter = computed(() => screen.editing.value?.record);
const blocked = computed(
  () =>
    lookup.pending.value || screen.sheetOpen.value || batch.pending.value || followUp.pending.value,
);
const matterById = computed(() => new Map(props.matters.records.map((row) => [row.id, row])));
const review = async (id: string) => {
  const selected = matterById.value.get(id);
  if (selected === undefined || blocked.value) return;
  const result = await lookup.run(id);
  if (result._tag !== "success") return;
  preview.value = result.value;
  draftMissing.value = false;
  screen.edit(selected);
};
const saved = () => {
  if (matter.value?.id !== undefined) screen.saved(matter.value.id);
};
/** Keep the action form mounted when a draft save would otherwise discard its input. */
const saveDraft = async () => {
  if (!actionDirty.value) return saved();
  const id = matter.value?.id;
  if (id === undefined) return;
  const result = await lookup.run(id);
  if (result._tag !== "success") return;
  draftMissing.value = result.value === undefined;
  if (result.value === undefined || !screen.sheetOpen.value) return;
  preview.value = result.value;
  draftVersion.value += 1;
};
const draftError = computed(() =>
  draftMissing.value
    ? { severity: "warning" as const, ...week.errors.decisionUnavailable }
    : lookup.message.value,
);
const stage = (entry: { choice: string; note: string }) => {
  if (preview.value === undefined) return;
  batch.stage(preview.value, entry);
  saved();
};
const stageFollowUp = (entry: FollowUpApproval) => {
  followUp.stage(entry);
  saved();
};
const focusKey = (id: string) => {
  const row = matterById.value.get(id);
  return row === undefined ? undefined : cardKey(row);
};

type PendingFocus = {
  cardId: string;
  matterKey: string;
  status: "deferred" | "open" | "withdrawn";
};
const pendingFocus = shallowRef<PendingFocus>();
const changed = (status: PendingFocus["status"]) => {
  const cardId = preview.value?.id;
  if (cardId !== undefined && matter.value !== undefined) {
    batch.remove(cardId);
    followUp.remove(cardId);
    pendingFocus.value = { cardId, matterKey: cardKey(matter.value), status };
  }
  saved();
};

// A confirmed or deferred card can move between lists when the vault index catches up.
const focusedElsewhere = (section: HTMLElement, key: string): boolean => {
  const { activeElement, body } = section.ownerDocument;
  return (
    activeElement !== null &&
    activeElement !== body &&
    activeElement.closest("[data-card-key]")?.getAttribute("data-card-key") !== key
  );
};
watch(
  [() => props.cards, pendingFocus],
  ([cards, pending]) => {
    const section = root.value;
    if (pending === undefined || section === undefined) return;
    const card = cards.find(({ id }) => id === pending.cardId);
    if (card?.values.status !== pending.status) return;
    pendingFocus.value = undefined;
    if (focusedElsewhere(section, pending.matterKey)) return;
    const target = [
      ...section.querySelectorAll<HTMLElement>("[data-card-key], [data-decision-id]"),
    ].find(
      (row) =>
        row.dataset["cardKey"] === pending.matterKey ||
        row.dataset["decisionId"] === pending.cardId,
    );
    target?.querySelector<HTMLElement>("[data-focus=edit]")?.focus();
  },
  { flush: "post" },
);

/** Why a candidate is put forward, in words, by its reason. */
const REASONS: Readonly<Record<SelectionReason, (candidate: Candidate) => string>> = {
  overdue: (candidate) => t.reasons.overdue(candidate.due ?? ""),
  "due-this-week": (candidate) => t.reasons["due-this-week"](candidate.due ?? ""),
  due: (candidate) => t.reasons.due(candidate.due ?? ""),
  age: (candidate) => t.reasons.age(candidate.age ?? 0),
  "age-unknown": () => t.reasons["age-unknown"](),
  focus: () => t.reasons.focus(),
};
const cardsOf = (candidates: readonly Candidate[]) =>
  candidates.map((candidate) => ({
    id: candidate.id,
    title:
      `${props.labels.get(candidate.id) ?? ""} ${props.outcomes.get(candidate.id) ?? ""}`.trim(),
    reason: REASONS[candidate.reason](candidate),
    step: props.steps.get(candidate.id),
  }));
const groups = computed(() => ({
  urgent: cardsOf(props.selection.urgent),
  selected: cardsOf(props.selection.selected),
  backlog: cardsOf(props.selection.backlog),
}));
const history = computed(() => {
  const active = new Set(
    [...props.selection.urgent, ...props.selection.selected].map(({ id }) => id),
  );
  return props.cards
    .filter((card) => {
      const { status, choice } = card.values;
      if (status === undefined || (status === "open" && choice === undefined)) return false;
      return !(card.values.matter_ids ?? []).some((id) => active.has(id));
    })
    .map((card) => {
      const linkedMatter = card.values.matter_ids?.find(
        (id) => matterById.value.get(id)?.values.community_id === card.values.community_id,
      );
      return {
        card,
        title: card.values.title ?? card.fileName,
        matter: linkedMatter,
        focusKey: linkedMatter === undefined ? undefined : focusKey(linkedMatter),
      };
    });
});
</script>

<template>
  <section
    ref="root"
    class="wm:flex wm:flex-col wm:gap-2"
    :aria-label="t.title"
    data-testid="week-decisions"
  >
    <div class="wm:flex wm:flex-wrap wm:items-baseline wm:justify-between wm:gap-2">
      <h3 ref="heading" tabindex="-1" class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
      <span class="wm:text-sm" data-testid="decisions-budget">
        {{ t.budget(selection.selected.length, selection.budget) }}
      </span>
    </div>
    <WeekHint step="decisions" :focus-after-dismiss="heading" />
    <p class="wm:text-xs wm:text-muted">{{ t.hint }}</p>
    <ErrorNotice v-if="lookup.message.value" :message="lookup.message.value" />
    <DecisionBatch
      :entries="batch.entries.value"
      :results="batch.results.value"
      :pending="batch.pending.value"
      :message="batch.message.value"
      @confirm="batch.confirm"
      @remove="batch.remove"
    />
    <DecisionFollowUpBatch
      :entries="followUp.entries.value"
      :results="followUp.results.value"
      :message="followUp.message.value"
      :busy="blocked"
      @prepare="followUp.prepare"
      @remove="followUp.remove"
    />
    <p v-if="groups.selected.length === 0" class="wm:text-sm wm:text-muted">{{ t.none }}</p>
    <ol v-else class="wm:flex wm:flex-col wm:gap-2" data-testid="decisions-selected">
      <DecisionCard
        v-for="card in groups.selected"
        :key="card.id"
        v-bind="card"
        :next-step="t.nextStep"
        :urgent="false"
        :busy="blocked"
        :data-card-key="focusKey(card.id)"
        @review="review(card.id)"
      />
    </ol>
    <template v-if="groups.urgent.length > 0">
      <h4 class="wm:text-sm wm:font-semibold wm:text-warning">{{ t.urgentTitle }}</h4>
      <p class="wm:text-xs wm:text-muted">{{ t.urgentHint }}</p>
      <ul class="wm:flex wm:flex-col wm:gap-2" data-testid="decisions-urgent">
        <DecisionCard
          v-for="card in groups.urgent"
          :key="card.id"
          v-bind="card"
          :next-step="t.nextStep"
          :urgent="true"
          :busy="blocked"
          :data-card-key="focusKey(card.id)"
          @review="review(card.id)"
        />
      </ul>
    </template>
    <details v-if="groups.backlog.length > 0" data-testid="decisions-backlog">
      <summary class="wm:cursor-pointer wm:text-sm wm:font-semibold">
        {{ t.backlogTitle(groups.backlog.length) }}
      </summary>
      <ul class="wm:mt-2 wm:flex wm:flex-col wm:gap-1 wm:text-sm">
        <li v-for="card in groups.backlog" :key="card.id" data-testid="decision-backlog">
          {{ card.title }} <span class="wm:text-xs wm:text-muted">· {{ card.reason }}</span>
        </li>
      </ul>
    </details>
    <DecisionHistory :cards="history" :busy="blocked" @review="review" />
    <DecisionCardSheet
      :state="screen"
      :matter="matter"
      :card="preview"
      :sources="sources"
      :today="today"
      :default-review-on="defaultReviewOn"
      :staged="batch.get(preview)"
      :follow-up-entry="followUp.get(preview?.id)"
      :draft-version="draftVersion"
      :draft-error="draftError"
      @done="saveDraft"
      @cancel="screen.close"
      @stage="stage"
      @stage-follow-up="stageFollowUp"
      @changed="changed"
      @action-dirty="actionDirty = $event"
    />
  </section>
</template>

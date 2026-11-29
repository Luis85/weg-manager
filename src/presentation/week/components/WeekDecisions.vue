<script setup lang="ts">
import { computed, shallowRef } from "vue";
import type { Matter, Source } from "../../../application/matters";
import type { RecordList } from "../../../application/notes";
import {
  findDecisionCard,
  type DecisionCard as StoredDecisionCard,
} from "../../../application/week";
import type { Candidate, Selection, SelectionReason } from "../../../domain/week";
import { matterType } from "../../../domain/matters";
import { cardKey, useRecordScreen } from "../../notes";
import { ErrorNotice, useMessages, useQuery } from "../../shell";
import DecisionCard from "./DecisionCard.vue";
import DecisionCardSheet from "./DecisionCardSheet.vue";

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
}>();
const t = useMessages().week.decisions;

const root = shallowRef<HTMLElement>();
const preview = shallowRef<StoredDecisionCard>();
const lookup = useQuery(findDecisionCard);
const screen = useRecordScreen({
  type: matterType,
  list: () => props.matters,
  root: () => root.value,
});
const matter = computed(() => screen.editing.value?.record);
const blocked = computed(() => lookup.pending.value || screen.sheetOpen.value);
const matterById = computed(() => new Map(props.matters.records.map((row) => [row.id, row])));
const review = async (id: string) => {
  const selected = matterById.value.get(id);
  if (selected === undefined || blocked.value) return;
  const result = await lookup.run(id);
  if (result._tag !== "success") return;
  preview.value = result.value;
  screen.edit(selected);
};
const saved = () => {
  if (matter.value?.id !== undefined) screen.saved(matter.value.id);
};
const focusKey = (id: string) => {
  const row = matterById.value.get(id);
  return row === undefined ? undefined : cardKey(row);
};

/** Why a candidate is put forward, in words, by its reason. */
const REASONS: Readonly<Record<SelectionReason, (candidate: Candidate) => string>> = {
  overdue: (candidate) => t.reasons.overdue(candidate.due ?? ""),
  "due-this-week": (candidate) => t.reasons["due-this-week"](candidate.due ?? ""),
  due: (candidate) => t.reasons.due(candidate.due ?? ""),
  age: (candidate) => t.reasons.age(candidate.age ?? 0),
  "age-unknown": () => t.reasons["age-unknown"](),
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
</script>

<template>
  <section
    ref="root"
    class="wm:flex wm:flex-col wm:gap-2"
    :aria-label="t.title"
    data-testid="week-decisions"
  >
    <div class="wm:flex wm:flex-wrap wm:items-baseline wm:justify-between wm:gap-2">
      <h3 class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
      <span class="wm:text-sm" data-testid="decisions-budget">
        {{ t.budget(selection.selected.length, selection.budget) }}
      </span>
    </div>
    <p class="wm:text-xs wm:text-muted">{{ t.hint }} {{ t.focusPending }}</p>
    <ErrorNotice v-if="lookup.message.value" :message="lookup.message.value" />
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
    <DecisionCardSheet
      :state="screen"
      :matter="matter"
      :card="preview"
      :sources="sources"
      @done="saved"
      @cancel="screen.close"
    />
  </section>
</template>

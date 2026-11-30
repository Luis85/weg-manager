<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef, watch } from "vue";
import {
  approveEscalationBatch,
  escalationDecisionState,
  type EscalationCase,
  type EscalationDecision,
  type ReviewedEscalation,
} from "../../../application/outbox";
import type { UserMessage } from "../../../application/shell";
import { describeError } from "../../../application/user-messages";
import type { CalendarDay } from "../../../domain/shell";
import type { ReactionIntent } from "../../matters";
import { ErrorNotice, useCommand, useMessages } from "../../shell";
import EscalationCard from "./EscalationCard.vue";

const props = defineProps<{
  community: string;
  label: string;
  cases: readonly EscalationCase[];
  decisions: readonly EscalationDecision[];
  labels: ReadonlyMap<string, string>;
  weekOf: CalendarDay;
  acuteDays: number;
  checked: (entry: EscalationCase) => boolean;
  revision: (entry: EscalationCase) => number;
}>();
const emit = defineEmits<{
  checked: [entry: EscalationCase, value: boolean];
  reaction: [intent: ReactionIntent];
}>();
const catalog = useMessages();
const t = catalog.week.escalation.approvals;
const command = useCommand(approveEscalationBatch);
type Staged = { readonly reviewed: ReviewedEscalation; readonly revision: number };
type Outcome = {
  readonly id: string;
  readonly title: string;
  readonly message: UserMessage | undefined;
};
const staged = shallowRef<ReadonlyMap<string, Staged>>(new Map());
const outcomes = shallowRef<readonly Outcome[]>([]);
const prior = (entry: EscalationCase) =>
  props.decisions.filter(({ values }) => values.matter_id === entry.matter.id);
const title = (entry: EscalationCase): string => {
  const name = entry.matter.values.outcome ?? entry.matter.fileName;
  const number = props.labels.get(entry.matter.id ?? "");
  return number === undefined ? name : `${number} · ${name}`;
};

const valid = (entry: EscalationCase, item: Staged): boolean => {
  const { reviewed, revision } = item;
  if (!props.checked(entry) || props.revision(entry) !== revision) return false;
  if (entry.evidenceKey !== reviewed.entry.evidenceKey || props.weekOf !== reviewed.basis.weekOf)
    return false;
  const status = escalationDecisionState(entry, prior(entry), reviewed.basis).kind;
  return status !== "paused" && status !== "approved";
};
const selected = computed(
  () =>
    new Map(
      props.cases.flatMap((entry) => {
        const id = entry.matter.id ?? "";
        const choice = staged.value.get(id);
        return choice !== undefined && valid(entry, choice) ? [[id, choice] as const] : [];
      }),
    ),
);
watch(
  selected,
  (current) => {
    if (current.size !== staged.value.size) staged.value = current;
  },
  { flush: "sync" },
);

const stage = (entry: EscalationCase, reviewed: ReviewedEscalation | undefined) => {
  if (entry.matter.id === undefined) return;
  const next = new Map(staged.value);
  if (reviewed === undefined) next.delete(entry.matter.id);
  else next.set(entry.matter.id, { reviewed, revision: props.revision(entry) });
  staged.value = next;
};
const approve = async () => {
  if (command.pending.value || selected.value.size === 0) return;
  const submitted = new Map(selected.value);
  const entries = [...submitted.values()].map((item) => item.reviewed);
  const result = await command.run(props.community, entries);
  if (result._tag !== "success") return;
  outcomes.value = result.value.flatMap((item) => {
    const source = submitted.get(item.matterId);
    if (source === undefined) return [];
    const failed = item.outcome === "failed";
    if (failed) emit("checked", source.reviewed.entry, false);
    return [
      {
        id: item.matterId,
        title: title(source.reviewed.entry),
        message: failed ? describeError(item.error, catalog) : undefined,
      },
    ];
  });
  const remaining = new Map(staged.value);
  for (const id of submitted.keys()) remaining.delete(id);
  staged.value = remaining;
};
</script>

<template>
  <section
    class="wm:flex wm:flex-col wm:gap-3"
    :aria-label="label"
    data-testid="escalation-community"
  >
    <h4 class="wm:text-sm wm:font-semibold">{{ label }}</h4>
    <ul class="wm:flex wm:flex-col wm:gap-3">
      <EscalationCard
        v-for="entry in cases"
        :key="entry.matter.path"
        :entry="entry"
        :title="title(entry)"
        :checked="checked(entry)"
        :decisions="prior(entry)"
        :revision="revision(entry)"
        :week-of="weekOf"
        :acute-days="acuteDays"
        :selected="selected.has(entry.matter.id ?? '')"
        :busy="command.pending.value"
        @checked="emit('checked', entry, $event)"
        @selection="stage(entry, $event)"
        @reaction="emit('reaction', $event)"
      />
    </ul>
    <div v-if="selected.size > 0" class="wm:flex wm:flex-wrap wm:items-center wm:gap-2">
      <p class="wm:text-sm">{{ t.count(selected.size) }}</p>
      <UButton
        type="button"
        :label="t.approve"
        :aria-disabled="command.pending.value ? 'true' : undefined"
        data-testid="escalation-approve-group"
        @click="approve"
      />
      <p class="wm:w-full wm:text-xs wm:text-muted">{{ t.approveScope }}</p>
    </div>
    <ErrorNotice v-if="command.message.value" :message="command.message.value" />
    <ul v-if="outcomes.length > 0" class="wm:flex wm:flex-col wm:gap-2" aria-live="polite">
      <li
        v-for="result in outcomes"
        :key="result.id"
        class="wm:flex wm:flex-col wm:gap-1 wm:text-sm"
        data-testid="escalation-approval-result"
      >
        <p>{{ result.title }} · {{ result.message ? t.failedResult : t.approvedResult }}</p>
        <ErrorNotice v-if="result.message" :message="result.message" />
      </li>
    </ul>
  </section>
</template>

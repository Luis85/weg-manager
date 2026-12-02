<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from "vue";
import type { Community } from "../../../application/communities";
import { contactList, contactListChanges } from "../../../application/contacts";
import type { Matter, Source } from "../../../application/matters";
import { rebuildNoteIndex, type RecordList } from "../../../application/notes";
import {
  dispatchCorrectionList,
  dispatchCorrectionListChanges,
  dispatchList,
  dispatchListChanges,
  escalationAssignmentList,
  escalationAssignmentListChanges,
  escalationCases,
  escalationDecisionList,
  escalationDecisionListChanges,
  type EscalationCase,
} from "../../../application/outbox";
import { describeError } from "../../../application/user-messages";
import type { ReactionKind } from "../../../domain/matters";
import type { CalendarDay } from "../../../domain/shell";
import { ReactionDialog, type ReactionIntent } from "../../matters";
import { ErrorNotice, WeekHint, useCommand, useMessages, useStream } from "../../shell";
import { useEscalationReview } from "../use-escalation-review";
import EscalationCommunity from "./EscalationCommunity.vue";

const props = defineProps<{
  matters: RecordList<Matter>;
  sources: RecordList<Source>;
  communities: RecordList<Community>;
  today: CalendarDay;
  weekOf: CalendarDay;
  acuteDays: number;
  labels: ReadonlyMap<string, string>;
}>();
const catalog = useMessages();
const t = catalog.week.escalation;
const reaction = shallowRef<ReactionIntent>();
const reactionNotice = shallowRef("");
const heading = useTemplateRef<HTMLElement>("heading");
const dispatches = useStream(dispatchList, dispatchListChanges);
const assignments = useStream(escalationAssignmentList, escalationAssignmentListChanges);
const corrections = useStream(dispatchCorrectionList, dispatchCorrectionListChanges);
const contacts = useStream(contactList, contactListChanges);
const decisions = useStream(escalationDecisionList, escalationDecisionListChanges);
const rebuild = useCommand(() => rebuildNoteIndex);
const inputs = computed(() => [
  props.matters,
  props.sources,
  props.communities,
  dispatches.value,
  assignments.value,
  corrections.value,
  contacts.value,
  decisions.value,
]);
const ready = computed(() =>
  inputs.value.every((list) => list.ready && list.failure === undefined),
);
const unavailable = computed(() => {
  const failure = inputs.value.find((list) => list.failure !== undefined)?.failure;
  return failure === undefined ? undefined : describeError(failure, catalog);
});
const cases = computed(() => {
  if (!ready.value) return [];
  return escalationCases({
    matters: props.matters.records,
    sources: props.sources.records,
    today: props.today,
    dispatches: dispatches.value.records,
    assignments: assignments.value.records,
    corrections: corrections.value.records,
    contacts: contacts.value.records,
  });
});
const review = useEscalationReview(() => cases.value);
watch(() => props.weekOf, review.reset, { flush: "sync" });
const recorded = (kind: ReactionKind) => {
  reactionNotice.value =
    kind === "fulfilment" ? catalog.matters.reactions.fulfilled : catalog.matters.reactions.saved;
  const entry = cases.value.find((item) => item.matter.id === reaction.value?.matter.id);
  if (entry !== undefined) review.set(entry, false);
};
const groups = computed(() => {
  const byCommunity = new Map<string, EscalationCase[]>();
  for (const entry of cases.value) {
    const id = entry.matter.values.community_id;
    if (id === undefined) continue;
    const entries = byCommunity.get(id) ?? [];
    entries.push(entry);
    byCommunity.set(id, entries);
  }
  return [...byCommunity].map(([id, entries]) => {
    const community = props.communities.records.find((each) => each.id === id);
    return {
      id,
      label: community?.values.name ?? community?.fileName ?? t.approvals.unknownCommunity,
      cases: entries,
      decisions: decisions.value.records.filter(({ values }) => values.community_id === id),
    };
  });
});
</script>

<template>
  <section class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.title" data-testid="week-escalation">
    <h3
      ref="heading"
      tabindex="-1"
      class="wm:text-base wm:font-semibold"
      data-testid="week-escalation-heading"
    >
      {{ t.title }}
    </h3>
    <WeekHint step="follow-up" :focus-after-dismiss="heading" />
    <div role="status" class="wm:contents">
      <p v-if="reactionNotice" class="wm:text-sm" data-testid="reaction-result">
        {{ reactionNotice }}
      </p>
    </div>
    <ErrorNotice v-if="unavailable" :message="unavailable" :handlers="{ retry: rebuild.run }" />
    <p v-else-if="!ready" role="status" class="wm:text-sm wm:text-muted">
      {{ catalog.week.screen.loading }}
    </p>
    <p v-else-if="cases.length === 0" class="wm:text-sm wm:text-muted">{{ t.none }}</p>
    <div v-else class="wm:flex wm:flex-col wm:gap-4">
      <EscalationCommunity
        v-for="group in groups"
        :key="group.id"
        :community="group.id"
        :label="group.label"
        :cases="group.cases"
        :decisions="group.decisions"
        :labels="labels"
        :week-of="weekOf"
        :acute-days="acuteDays"
        :checked="review.checked"
        :revision="review.revision"
        @checked="review.set"
        @reaction="reaction = $event"
      />
    </div>
    <ReactionDialog :intent="reaction" :today="today" :fallback="heading" @saved="recorded" />
  </section>
</template>

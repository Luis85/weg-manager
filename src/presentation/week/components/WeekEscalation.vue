<script setup lang="ts">
import { computed } from "vue";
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
  type EscalationCase,
} from "../../../application/outbox";
import { describeError } from "../../../application/user-messages";
import type { CalendarDay } from "../../../domain/shell";
import { ErrorNotice, useCommand, useMessages, useStream } from "../../shell";
import { useEscalationReview } from "../use-escalation-review";
import EscalationCard from "./EscalationCard.vue";

const props = defineProps<{
  matters: RecordList<Matter>;
  sources: RecordList<Source>;
  today: CalendarDay;
  labels: ReadonlyMap<string, string>;
}>();
const catalog = useMessages();
const t = catalog.week.escalation;
const dispatches = useStream(dispatchList, dispatchListChanges);
const assignments = useStream(escalationAssignmentList, escalationAssignmentListChanges);
const corrections = useStream(dispatchCorrectionList, dispatchCorrectionListChanges);
const contacts = useStream(contactList, contactListChanges);
const rebuild = useCommand(() => rebuildNoteIndex);
const inputs = computed(() => [
  props.matters,
  props.sources,
  dispatches.value,
  assignments.value,
  corrections.value,
  contacts.value,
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
const title = (entry: EscalationCase): string => {
  const number = props.labels.get(entry.matter.id ?? "");
  const name = entry.matter.values.outcome ?? entry.matter.fileName;
  return number === undefined ? name : `${number} · ${name}`;
};
</script>

<template>
  <section class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.title" data-testid="week-escalation">
    <h3 class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
    <ErrorNotice v-if="unavailable" :message="unavailable" :handlers="{ retry: rebuild.run }" />
    <p v-else-if="!ready" role="status" class="wm:text-sm wm:text-muted">
      {{ catalog.week.screen.loading }}
    </p>
    <p v-else-if="cases.length === 0" class="wm:text-sm wm:text-muted">{{ t.none }}</p>
    <ul v-else class="wm:flex wm:flex-col wm:gap-3">
      <EscalationCard
        v-for="entry in cases"
        :key="entry.matter.path"
        :entry="entry"
        :title="title(entry)"
        :checked="review.checked(entry)"
        @checked="review.set(entry, $event)"
      />
    </ul>
  </section>
</template>

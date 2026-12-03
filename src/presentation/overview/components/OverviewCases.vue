<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef, useTemplateRef, watch } from "vue";
import type { Matter } from "../../../application/matters";
import type { OverviewData } from "../../../application/overview";
import { effectiveMatterUrgency, matterType } from "../../../domain/matters";
import { RecordSheet, useRecordScreen } from "../../notes";
import { useMessages } from "../../shell";
import OverviewMatterRow from "./OverviewMatterRow.vue";
import OverviewUrgencyForm from "./OverviewUrgencyForm.vue";

const props = defineProps<{
  data: OverviewData;
  communityName: (id: string | undefined) => string;
  refreshing: boolean;
  takeReturnTarget: () => string | undefined;
}>();
const emit = defineEmits<{ create: [] }>();
const t = useMessages().overview;
const root = useTemplateRef<HTMLElement>("root");
const heading = useTemplateRef<HTMLElement>("heading");
const returningTo = props.takeReturnTarget();
const success = shallowRef("");
const dirty = shallowRef(false);
const busy = shallowRef(false);
let trigger: HTMLElement | undefined;
const screen = useRecordScreen({
  type: matterType,
  list: () => ({ records: props.data.activeMatters, ready: true, failure: undefined }),
  root: () => root.value ?? undefined,
  additionalDirty: () => dirty.value,
});
const close = () => {
  if (!busy.value) screen.requestClose();
};
const state = {
  ...screen,
  requestClose: close,
  sheetDismissible: computed(() => !busy.value && screen.sheetDismissible.value),
  sheet: {
    ...screen.sheet,
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      (trigger?.isConnected === true ? trigger : heading.value)?.focus();
    },
  },
};
const editing = computed(() => screen.editing.value?.record);
const edit = (matter: Matter, event: MouseEvent) => {
  trigger = event.currentTarget as HTMLElement;
  success.value = "";
  screen.edit(matter);
};
const saved = () => {
  const id = editing.value?.id;
  if (id === undefined) return;
  trigger = undefined;
  success.value = t.urgency.saved;
  screen.saved(id);
};
const dateMap = computed(() => {
  const dates = new Map<string, OverviewData["deadlines"][number][]>();
  for (const deadline of props.data.deadlines) {
    const path = deadline.matter.path;
    const existing = dates.get(path) ?? [];
    existing.push(deadline);
    dates.set(path, existing);
  }
  return dates;
});
const priorities = computed(() => {
  const retained = props.data.activeMatters.filter(
    ({ values }) =>
      effectiveMatterUrgency(values) === "deferred" &&
      (values.due_on ?? values.follow_up_on) !== undefined,
  );
  const entries = [
    ...props.data.urgent,
    ...props.data.deadlines.map(({ matter }) => matter),
    ...retained,
  ];
  return [...new Map(entries.map((matter) => [matter.path, matter])).values()].toSorted(
    (first, second) => deprioritized(first) - deprioritized(second),
  );
});
const deprioritized = ({ values }: Matter) => Number(effectiveMatterUrgency(values) === "deferred");
const other = computed(() => {
  const listed = new Set(priorities.value.map(({ path }) => path));
  return props.data.activeMatters.filter(({ path }) => !listed.has(path));
});
const empty = computed(() => !props.refreshing && priorities.value.length === 0);
const reopenOther = computed(
  () => returningTo !== undefined && other.value.some(({ id }) => id === returningTo),
);
watch(
  root,
  (section) => {
    if (section === null || returningTo === undefined) return;
    const action = section.querySelector<HTMLElement>(
      `[data-matter-id="${returningTo}"] [data-testid=overview-open-matter]`,
    );
    (action ?? heading.value)?.focus();
  },
  { flush: "post" },
);
</script>

<template>
  <section ref="root" :aria-label="t.matters.title" class="wm:flex wm:flex-col wm:gap-2">
    <h3 ref="heading" tabindex="-1" class="wm:text-base wm:font-semibold">{{ t.matters.title }}</h3>
    <div role="status" class="wm:contents">
      <p v-if="success" class="wm:text-sm" data-testid="overview-urgency-result">{{ success }}</p>
    </div>
    <div v-if="empty" class="wm:flex wm:flex-col wm:items-start wm:gap-2">
      <p class="wm:text-sm wm:text-muted">{{ t.matters.empty }}</p>
      <UButton
        type="button"
        size="sm"
        variant="outline"
        color="neutral"
        :label="t.firstSteps.createMatter"
        @click="emit('create')"
      />
    </div>
    <ul
      v-if="priorities.length > 0"
      class="wm:flex wm:flex-col wm:gap-2"
      data-testid="overview-priority"
    >
      <OverviewMatterRow
        v-for="matter in priorities"
        :key="matter.path"
        :matter="matter"
        :community="communityName(matter.values.community_id)"
        :dates="dateMap.get(matter.path) ?? []"
        @edit="edit(matter, $event)"
      />
    </ul>
    <details
      v-if="other.length > 0"
      :open="reopenOther"
      class="wm:rounded-md wm:border wm:border-default wm:p-3"
    >
      <summary class="wm:cursor-pointer wm:text-sm wm:font-medium" data-testid="overview-other">
        {{ t.matters.other(other.length) }}
      </summary>
      <ul class="wm:mt-2 wm:flex wm:flex-col wm:gap-2">
        <OverviewMatterRow
          v-for="matter in other"
          :key="matter.path"
          :matter="matter"
          :community="communityName(matter.values.community_id)"
          :dates="[]"
          @edit="edit(matter, $event)"
        />
      </ul>
    </details>
    <RecordSheet :title="t.urgency.change" :state="state">
      <template #body>
        <OverviewUrgencyForm
          v-if="editing"
          :matter="editing"
          :community="communityName(editing.values.community_id)"
          @saved="saved"
          @cancel="close"
          @dirty="dirty = $event"
          @busy="busy = $event"
        />
      </template>
    </RecordSheet>
  </section>
</template>

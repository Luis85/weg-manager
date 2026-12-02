<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from "vue";
import type { Community } from "../../../application/communities";
import {
  dispatchCorrectionList,
  dispatchCorrectionListChanges,
  dispatchList,
  dispatchListChanges,
  type Dispatch,
} from "../../../application/outbox";
import { dispatchType } from "../../../domain/outbox";
import { RecordSheet, cardKey, useRecordScreen } from "../../notes";
import { ErrorNotice, WeekHint, useMessages, useStream } from "../../shell";
import type { DispatchIntent } from "../dispatch-intent";
import DispatchCorrectionForm from "./DispatchCorrectionForm.vue";
import DispatchPreviewForm from "./DispatchPreviewForm.vue";
import OutboxDispatchReceipt from "./OutboxDispatchReceipt.vue";

const props = defineProps<{
  intent: DispatchIntent | undefined;
  communities: readonly Community[];
}>();
const t = useMessages().outbox;
const root = useTemplateRef<HTMLElement>("root");
const heading = useTemplateRef<HTMLElement>("heading");
const drafts = useStream(dispatchList, dispatchListChanges);
const corrections = useStream(dispatchCorrectionList, dispatchCorrectionListChanges);
const activeIntent = shallowRef<DispatchIntent>();
const dirty = shallowRef(false);
const focusFrom = shallowRef<HTMLElement>();
const screen = useRecordScreen({
  type: dispatchType,
  list: () => drafts.value,
  root: () => root.value ?? undefined,
  additionalDirty: () => dirty.value,
});
const { editing, empty, failure, retry, close, saved } = screen;
const existing = computed(() => editing.value?.record);
const title = computed(() =>
  existing.value === undefined ? t.dispatch.formTitle : t.dispatch.correctionTitle,
);
const state = {
  ...screen,
  sheet: {
    ...screen.sheet,
    onCloseAutoFocus: (event: Event) => {
      const trigger = focusFrom.value;
      focusFrom.value = undefined;
      if (trigger?.isConnected === true) {
        event.preventDefault();
        trigger.focus();
      } else {
        screen.sheet.onCloseAutoFocus(event);
      }
    },
  },
};

watch(
  () => props.intent,
  (next) => {
    if (next === undefined || screen.sheetOpen.value) return;
    focusFrom.value = next.trigger;
    activeIntent.value = next;
    screen.create();
  },
);
const correct = (receipt: Dispatch, trigger: HTMLElement) => {
  activeIntent.value = undefined;
  focusFrom.value = trigger;
  screen.edit(receipt);
};
const recorded = (id: string) => {
  focusFrom.value = undefined;
  saved(id);
};
const corrected = () => {
  const id = existing.value?.id;
  if (id !== undefined) recorded(id);
};
const community = (entry: Dispatch) => {
  const row = props.communities.find(({ id }) => id === entry.values.community_id);
  return row?.values.name ?? row?.fileName ?? t.unknownCommunity;
};
const related = (entry: Dispatch) =>
  corrections.value.records.filter(
    (note) =>
      entry.id !== undefined &&
      note.values.dispatch_id === entry.id &&
      note.values.community_id === entry.values.community_id,
  );
</script>

<template>
  <section ref="root" class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.dispatch.section">
    <h3 ref="heading" tabindex="-1" class="wm:text-base wm:font-semibold">
      {{ t.dispatch.section }}
    </h3>
    <WeekHint step="send" :focus-after-dismiss="heading" />
    <ErrorNotice v-if="failure" :message="failure" :handlers="{ retry }" />
    <p v-if="empty" class="wm:text-sm wm:text-muted">{{ t.dispatch.empty }}</p>
    <ul class="wm:flex wm:flex-col wm:gap-2">
      <OutboxDispatchReceipt
        v-for="entry in drafts.records"
        :key="cardKey(entry)"
        :receipt="entry"
        :community="community(entry)"
        :corrections="related(entry)"
        :data-card-key="cardKey(entry)"
        @correct="correct"
      />
    </ul>
    <RecordSheet :title="title" :state="state">
      <template #body>
        <DispatchCorrectionForm
          v-if="existing"
          :receipt="existing"
          @saved="corrected"
          @cancel="close"
          @dirty="dirty = $event"
        />
        <DispatchPreviewForm
          v-else-if="activeIntent && editing"
          :intent="activeIntent"
          :communities="communities"
          @saved="recorded"
          @cancel="close"
          @dirty="dirty = $event"
        />
      </template>
    </RecordSheet>
  </section>
</template>

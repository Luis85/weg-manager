<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from "vue";
import type { Matter } from "../../../application/matters";
import { matterType, type ReactionKind } from "../../../domain/matters";
import { RecordSheet, useRecordScreen } from "../../notes";
import { useMessages } from "../../shell";
import type { ReactionIntent } from "../reaction-intent";
import ReactionForm from "./ReactionForm.vue";

const props = defineProps<{
  intent: ReactionIntent | undefined;
  today: string;
  fallback: HTMLElement | null;
}>();
const emit = defineEmits<{ saved: [kind: ReactionKind] }>();
const t = useMessages().matters.reactions;
const root = useTemplateRef<HTMLElement>("root");
const dirty = shallowRef(false);
const pending = shallowRef(false);
let trigger: HTMLElement | undefined;
const screen = useRecordScreen({
  type: matterType,
  list: () => ({
    records: props.intent === undefined ? [] : [props.intent.matter],
    ready: true,
    failure: undefined,
  }),
  root: () => root.value ?? undefined,
  additionalDirty: () => dirty.value,
});
const record = computed(() => screen.editing.value?.record);
const close = () => {
  if (!pending.value) screen.requestClose();
};
const state = {
  ...screen,
  requestClose: close,
  sheetDismissible: computed(() => !pending.value && screen.sheetDismissible.value),
  sheet: {
    ...screen.sheet,
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      const target = trigger?.isConnected === true ? trigger : props.fallback;
      trigger = undefined;
      target?.focus();
    },
  },
};
watch(
  () => props.intent,
  (intent) => {
    if (intent === undefined || screen.sheetOpen.value) return;
    trigger = intent.trigger;
    screen.edit(intent.matter);
  },
);
const saved = (matter: Matter, kind: ReactionKind) => {
  if (matter.id === undefined) return;
  if (kind === "fulfilment") trigger = undefined;
  screen.saved(matter.id);
  emit("saved", kind);
};
</script>

<template>
  <div ref="root" class="wm:contents">
    <RecordSheet :title="t.open" :state="state">
      <template #body>
        <ReactionForm
          v-if="record"
          :matter="record"
          :today="today"
          @saved="saved(record, $event)"
          @cancel="close"
          @dirty="dirty = $event"
          @pending="pending = $event"
        />
      </template>
    </RecordSheet>
  </div>
</template>

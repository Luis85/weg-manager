<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef, useTemplateRef } from "vue";
import type { Community } from "../../../application/communities";
import type { Matter } from "../../../application/matters";
import type { RecordList } from "../../../application/notes";
import type { UserMessage } from "../../../application/shell";
import type { Handover, ScopedHandover } from "../../../application/week";
import { selectableIds } from "../../../domain/communities";
import { handoverType } from "../../../domain/week";
import { RecordSheet, useRecordScreen } from "../../notes";
import { useMessages } from "../../shell";
import HandoverForm from "./HandoverForm.vue";
import HandoverPanel from "./HandoverPanel.vue";

const props = defineProps<{
  current: ScopedHandover | undefined;
  list: RecordList<Handover>;
  scope: string | undefined;
  loading: boolean;
  message: UserMessage | undefined;
  communities: readonly Community[];
  matters: readonly Matter[];
}>();
const t = useMessages().week.handover;
const root = useTemplateRef<HTMLElement>("root");
const dirty = shallowRef(false);
const busy = shallowRef(false);
const success = shallowRef(false);
const state = useRecordScreen({
  type: handoverType,
  list: () => props.list,
  root: () => root.value ?? undefined,
  additionalDirty: () => dirty.value,
});
const requestClose = () => {
  if (!busy.value) state.requestClose();
};
const sheet = {
  ...state,
  requestClose,
  sheetDismissible: computed(() => !busy.value && state.sheetDismissible.value),
};
const start = () => {
  success.value = false;
  state.create();
};
const saved = () => {
  success.value = true;
  dirty.value = false;
  state.requestClose();
};
const names = computed(
  () => new Map(props.communities.map(({ id, values, fileName }) => [id, values.name ?? fileName])),
);
const communityName = (id: string) => names.value.get(id) ?? t.unknownCommunity;
const canWrite = computed(
  () =>
    props.list.ready &&
    props.list.failure === undefined &&
    selectableIds(props.communities).length > 0,
);
</script>

<template>
  <div ref="root" class="wm:flex wm:flex-col wm:gap-2">
    <HandoverPanel
      :current="current"
      :scope="scope"
      :loading="loading"
      :message="message"
      :matters="matters"
      :community-name="communityName"
      show-hint
    >
      <template #action>
        <UButton
          v-if="canWrite"
          type="button"
          size="sm"
          :label="t.open"
          data-focus="add"
          data-testid="handover-open"
          @click="start"
        />
      </template>
    </HandoverPanel>
    <div role="status" class="wm:contents">
      <p v-if="success" class="wm:text-sm" data-testid="handover-result">{{ t.saved }}</p>
    </div>
    <RecordSheet :title="t.open" :state="sheet">
      <template #body>
        <HandoverForm
          v-if="state.editing.value"
          :scope="scope"
          :communities="communities"
          :matters="matters"
          @dirty="dirty = $event"
          @busy="busy = $event"
          @cancel="requestClose"
          @saved="saved"
        />
      </template>
    </RecordSheet>
  </div>
</template>

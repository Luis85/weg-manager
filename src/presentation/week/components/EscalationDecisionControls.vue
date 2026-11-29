<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, shallowRef, useTemplateRef, watch } from "vue";
import type {
  escalationDecisionState,
  EscalationCase,
  ReviewedEscalation,
} from "../../../application/outbox";
import type { CalendarDay } from "../../../domain/shell";
import { useMessages } from "../../shell";
import EscalationDecisionForm from "./EscalationDecisionForm.vue";

const props = defineProps<{
  entry: EscalationCase;
  reviewed: ReviewedEscalation | undefined;
  today: CalendarDay;
  state: ReturnType<typeof escalationDecisionState>;
  selected: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{ selection: [value: ReviewedEscalation | undefined]; changed: [] }>();
const t = useMessages().week.escalation.approvals;
const root = useTemplateRef<HTMLElement>("root");
const mode = shallowRef<"acute" | "pause">();
const previousPause = computed(() =>
  props.state.kind === "paused" ? props.state.decision : undefined,
);
const allowed = computed(() => props.reviewed !== undefined && !props.busy);
const choose = (event: Event) => {
  if (!allowed.value) return;
  emit("selection", (event.target as HTMLInputElement).checked ? props.reviewed : undefined);
};
const begin = async (next: "acute" | "pause") => {
  if (next === "acute" && !allowed.value) return;
  mode.value = next;
  await nextTick();
  root.value?.querySelector("textarea")?.focus();
};
const close = async () => {
  const before = mode.value;
  mode.value = undefined;
  await nextTick();
  root.value?.querySelector<HTMLElement>(`[data-testid=escalation-${before}]`)?.focus();
};
const saved = () => {
  emit("changed");
  void close();
};
watch(allowed, (available) => {
  if (!available && mode.value === "acute") void close();
});
</script>

<template>
  <div ref="root" class="wm:flex wm:flex-col wm:gap-2">
    <EscalationDecisionForm
      v-if="mode"
      :mode="mode"
      :entry="entry"
      :reviewed="reviewed"
      :today="today"
      :previous-pause="previousPause"
      @cancel="close"
      @saved="saved"
    />
    <div v-else class="wm:flex wm:flex-wrap wm:items-center wm:gap-2">
      <label v-if="reviewed" class="wm:flex wm:items-center wm:gap-2 wm:text-sm">
        <input
          type="checkbox"
          :checked="selected"
          :disabled="busy"
          data-testid="escalation-select-approval"
          @change="choose"
        />
        {{ t.select }}
      </label>
      <UButton
        v-if="reviewed"
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="t.acute"
        :aria-disabled="busy ? 'true' : undefined"
        data-testid="escalation-acute"
        @click="begin('acute')"
      />
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="previousPause ? t.editPause : t.pause"
        :aria-disabled="busy ? 'true' : undefined"
        data-testid="escalation-pause"
        @click="!busy && begin('pause')"
      />
    </div>
  </div>
</template>

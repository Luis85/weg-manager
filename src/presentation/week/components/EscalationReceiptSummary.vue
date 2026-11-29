<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import type { Dispatch, DispatchCorrection } from "../../../application/outbox";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";

const props = defineProps<{
  receipt: Dispatch;
  corrections: readonly DispatchCorrection[];
  wording: string;
  status: string;
  action: string;
  disabled: boolean;
}>();
const emit = defineEmits<{ begin: [event: Event] }>();
const t = useMessages().week.escalation;
const name = computed(() => props.receipt.values.title ?? props.receipt.fileName);
</script>

<template>
  <div class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2">
    <div class="wm:flex wm:flex-col wm:gap-1 wm:text-sm">
      <p class="wm:font-medium">{{ name }}</p>
      <p>{{ wording }}</p>
      <p class="wm:text-muted">{{ status }}</p>
    </div>
    <div class="wm:flex wm:flex-wrap wm:items-start wm:gap-2">
      <OpenNoteButton :path="receipt.path" :name="name" />
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="action"
        :aria-label="`${action} · ${name}`"
        :aria-disabled="disabled ? 'true' : undefined"
        data-testid="escalation-assign"
        @click="emit('begin', $event)"
      />
    </div>
  </div>
  <div
    v-for="correction in corrections"
    :key="correction.path"
    class="wm:flex wm:flex-col wm:gap-1 wm:text-sm"
  >
    <p class="wm:whitespace-pre-wrap wm:wrap-anywhere">
      {{ t.correction }} · {{ correction.values.corrected_on }} · {{ correction.values.remark }}
    </p>
    <OpenNoteButton
      :path="correction.path"
      :name="correction.values.title ?? correction.fileName"
    />
  </div>
</template>

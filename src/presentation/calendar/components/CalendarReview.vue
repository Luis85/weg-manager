<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useTemplateRef } from "vue";
import type { CalendarPreview } from "../../../application/calendar";
import { useMessages } from "../../shell";

defineProps<{ event: CalendarPreview; blocked: boolean }>();
const emit = defineEmits<{ save: [] }>();
const t = useMessages().calendar;
const review = useTemplateRef<HTMLElement>("review");
const containsFocus = () => {
  const element = review.value;
  return element?.contains(element.ownerDocument.activeElement) ?? false;
};
defineExpose({ focus: () => review.value?.focus(), containsFocus });
</script>

<template>
  <section
    ref="review"
    tabindex="-1"
    class="wm:flex wm:flex-col wm:items-start wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    :aria-label="t.preview"
    data-testid="calendar-preview"
  >
    <h3 class="wm:font-semibold">{{ t.preview }}</h3>
    <dl class="wm:grid wm:grid-cols-[auto_1fr] wm:gap-x-3 wm:gap-y-1 wm:text-sm">
      <dt>{{ t.date }}</dt>
      <dd>{{ event.day }}</dd>
      <dt>{{ t.dateKind }}</dt>
      <dd>{{ t.dateKinds[event.kind] }}</dd>
      <dt>{{ t.eventTitle }}</dt>
      <dd class="wm:wrap-anywhere" data-testid="calendar-preview-title">{{ event.summary }}</dd>
    </dl>
    <p
      v-if="event.dateChanged"
      role="status"
      class="wm:text-sm"
      data-testid="calendar-date-changed"
    >
      {{ t.dateChanged }}
    </p>
    <p class="wm:text-sm">{{ t.manualImport }}</p>
    <UButton
      type="button"
      :label="t.save"
      :aria-disabled="blocked"
      data-testid="calendar-save"
      @click="emit('save')"
    />
  </section>
</template>

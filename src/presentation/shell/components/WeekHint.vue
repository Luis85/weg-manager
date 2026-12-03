<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { nextTick, useId, useTemplateRef } from "vue";
import {
  hiddenWeekHints,
  hiddenWeekHintsChanges,
  hideAllWeekHints,
  hideWeekHint,
  visibleAreaHint,
  visibleAreaHintChanges,
  type WeekHintStep,
} from "../../../application/shell";
import { useCommand, useMessages } from "../runtime/use-runtime";
import { useStream } from "../runtime/use-stream";

const props = defineProps<{
  readonly step: WeekHintStep;
  readonly focusAfterDismiss: HTMLElement | null;
}>();
const t = useMessages().shell.weekHints;
const hidden = useStream(hiddenWeekHints, hiddenWeekHintsChanges);
const areaHint = useStream(visibleAreaHint, visibleAreaHintChanges);
const dismiss = useCommand(hideWeekHint);
const dismissAll = useCommand(hideAllWeekHints);
const label = useId();
const group = useTemplateRef<HTMLElement>("group");
const acknowledge = async (all: boolean) => {
  const element = group.value;
  if (element === null) return;
  const document = element.ownerDocument;
  const active = document.activeElement;
  const hadFocus = element.contains(active);
  const result = await (all ? dismissAll.run() : dismiss.run(props.step));
  if (!hadFocus || result._tag !== "success") return;
  await nextTick();
  if (document.activeElement === document.body || document.activeElement === active) {
    props.focusAfterDismiss?.focus();
  }
};
</script>

<template>
  <div
    v-if="areaHint === undefined && !hidden.includes(step)"
    ref="group"
    role="group"
    :aria-labelledby="label"
    :data-testid="`week-hint-${step}`"
    class="wm:flex wm:flex-col wm:gap-1 wm:rounded-md wm:bg-elevated wm:px-3 wm:py-2 wm:text-sm"
  >
    <p :id="label">{{ t.steps[step] }}</p>
    <div class="wm:flex wm:flex-wrap wm:items-center wm:gap-2">
      <UButton
        type="button"
        size="xs"
        color="neutral"
        variant="outline"
        :label="t.dismiss"
        data-testid="week-hint-dismiss"
        @click="acknowledge(false)"
      />
      <UButton
        type="button"
        size="xs"
        color="neutral"
        variant="ghost"
        :label="t.dismissAll"
        data-testid="week-hint-dismiss-all"
        @click="acknowledge(true)"
      />
    </div>
  </div>
</template>

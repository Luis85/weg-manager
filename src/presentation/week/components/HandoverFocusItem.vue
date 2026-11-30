<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { openHandoverMatter, type ScopedHandover } from "../../../application/week";
import { ErrorNotice, useCommand, useMessages } from "../../shell";

const props = defineProps<{
  focus: ScopedHandover["focuses"][number];
  community: string;
  matterName: string | undefined;
}>();
const t = useMessages().notes.openNote;
const command = useCommand(openHandoverMatter);
const open = () => {
  if (!command.pending.value) void command.run(props.focus);
};
</script>

<template>
  <li
    class="wm:flex wm:flex-wrap wm:justify-between wm:gap-2 wm:border-l-2 wm:border-default wm:pl-2"
    data-testid="handover-focus"
  >
    <div class="wm:text-sm wm:wrap-anywhere">
      <p class="wm:font-medium">{{ focus.text }}</p>
      <p class="wm:text-xs wm:text-muted">{{ community }}</p>
      <p v-if="matterName" class="wm:text-xs wm:text-muted">{{ matterName }}</p>
    </div>
    <UButton
      v-if="matterName"
      type="button"
      size="sm"
      color="neutral"
      variant="outline"
      icon="i-lucide-external-link"
      :label="t.label"
      :aria-label="t.labelFor(matterName)"
      :aria-disabled="command.pending.value ? 'true' : undefined"
      data-testid="handover-matter-open"
      @click="open"
    />
    <ErrorNotice v-if="command.message.value" :message="command.message.value" />
  </li>
</template>

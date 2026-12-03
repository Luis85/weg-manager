<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { openSourceFile } from "../../../application/matters";
import type { MessageBundlePreview } from "../../../application/outbox";
import { ErrorNotice, useCommand, useMessages } from "../../shell";
import AttachmentDisclosure from "./AttachmentDisclosure.vue";

const props = defineProps<{
  choices: MessageBundlePreview["attachments"];
  selected: readonly string[];
  testId?: string;
}>();
const emit = defineEmits<{ change: [paths: string[]] }>();
const t = useMessages().outbox;
const open = useCommand(openSourceFile);
const toggle = (path: string, event: Event) => {
  const checked = (event.target as HTMLInputElement).checked;
  emit(
    "change",
    checked ? [...props.selected, path] : props.selected.filter((item) => item !== path),
  );
};
const openOriginal = (path: string) => {
  if (!open.pending.value) void open.run(path);
};
</script>

<template>
  <fieldset class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2">
    <legend class="wm:text-sm wm:font-semibold">{{ t.originals }}</legend>
    <p v-if="choices.length === 0" class="wm:text-sm wm:text-muted">{{ t.noOriginals }}</p>
    <div
      v-for="item in choices"
      :key="item.path"
      class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2"
    >
      <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1">
        <label
          class="wm:flex wm:min-w-0 wm:items-center wm:gap-2 wm:text-sm wm:@max-[448px]/sheet:min-h-[44px]"
        >
          <input
            type="checkbox"
            class="wm:shrink-0"
            :checked="selected.includes(item.path)"
            :value="item.path"
            :data-testid="testId ?? 'outbox-attachment-choice'"
            @change="toggle(item.path, $event)"
          />
          <span class="wm:wrap-anywhere">{{ item.path }}</span>
        </label>
        <AttachmentDisclosure :reason="item.disclosure" />
      </div>
      <UButton
        type="button"
        size="xs"
        color="neutral"
        variant="outline"
        icon="i-lucide-external-link"
        :aria-label="t.openOriginal(item.name)"
        :aria-disabled="open.pending.value ? 'true' : undefined"
        data-testid="outbox-original-open"
        @click="openOriginal(item.path)"
      />
    </div>
    <ErrorNotice v-if="open.message.value" :message="open.message.value" />
  </fieldset>
</template>

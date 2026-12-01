<script setup lang="ts">
import { useMessages } from "../../shell";
import OutboxChoiceList from "./OutboxChoiceList.vue";

defineProps<{
  sections: readonly { readonly id: string; readonly label: string; readonly text: string }[];
  attachments: readonly { readonly path: string; readonly name: string }[];
  sectionIds: readonly string[];
  attachmentPaths: readonly string[];
}>();
const emit = defineEmits<{ sections: [ids: string[]]; attachments: [paths: string[]] }>();
const t = useMessages().outbox.output;
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-4">
    <OutboxChoiceList
      v-if="sections.length > 0"
      :items="sections.map(({ id, label, text }) => ({ id, title: label, detail: text }))"
      :selected="sectionIds"
      :label="t.sections"
      :error="false"
      test-id="output-section-choice"
      @change="emit('sections', $event)"
    />
    <p v-else class="wm:text-sm wm:text-muted">{{ t.noSections }}</p>
    <OutboxChoiceList
      v-if="attachments.length > 0"
      :items="attachments.map(({ path, name }) => ({ id: path, title: name, detail: path }))"
      :selected="attachmentPaths"
      :label="t.attachments"
      :error="false"
      test-id="output-attachment-choice"
      @change="emit('attachments', $event)"
    />
    <p v-else class="wm:text-sm wm:text-muted">{{ t.noAttachments }}</p>
  </div>
</template>

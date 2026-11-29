<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import type { OwnerInformationInput } from "../../../domain/outbox";
import { useMessages } from "../../shell";

const props = defineProps<{ content: OwnerInformationInput; busy: boolean }>();
const emit = defineEmits<{ open: [path: string] }>();
const t = useMessages().outbox;
const facts = computed(() => [
  { label: t.owner.facts, value: props.content.facts },
  { label: t.owner.deadlines, value: props.content.deadlines },
  { label: t.owner.actions, value: props.content.actions },
]);
</script>

<template>
  <dl class="wm:grid wm:grid-cols-[auto_1fr] wm:gap-x-3 wm:gap-y-1 wm:text-sm">
    <template v-for="entry in facts" :key="entry.label">
      <dt class="wm:font-semibold">{{ entry.label }}</dt>
      <dd class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ entry.value || t.owner.noShared }}</dd>
    </template>
  </dl>
  <div class="wm:flex wm:flex-col wm:gap-1">
    <h5 class="wm:text-sm wm:font-semibold">{{ t.attachments }}</h5>
    <ul v-if="content.attachment_paths.length > 0" class="wm:text-sm">
      <li
        v-for="path in content.attachment_paths"
        :key="path"
        class="wm:flex wm:flex-wrap wm:items-center wm:gap-2"
      >
        <span class="wm:wrap-anywhere">{{ path }}</span>
        <UButton
          type="button"
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-lucide-external-link"
          :aria-label="t.openOriginal(path)"
          :aria-disabled="busy ? 'true' : undefined"
          data-testid="outbox-owner-review-original"
          @click="!busy && emit('open', path)"
        />
      </li>
    </ul>
    <p v-else class="wm:text-sm wm:text-muted">{{ t.noAttachments }}</p>
  </div>
</template>

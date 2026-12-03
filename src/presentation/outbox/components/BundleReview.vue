<script setup lang="ts">
import { computed } from "vue";
import { messageBundleAttachmentText } from "../../../domain/outbox";
import { useMessages } from "../../shell";

const props = defineProps<{
  text: string;
  attachmentPaths: readonly string[];
  externalPaths: readonly string[];
  checking?: boolean;
  community: string;
  recipient: string;
  language: "de" | "en";
}>();
const t = useMessages().outbox;
const attachmentText = computed(() => messageBundleAttachmentText(props.externalPaths));
const noAttachments = computed(() =>
  props.attachmentPaths.length === 0 ? t.noAttachments : t.noEligibleAttachments,
);
</script>

<template>
  <section
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2 wm:wrap-anywhere"
    :aria-label="t.preview"
    data-testid="outbox-bundle-preview"
  >
    <h4 class="wm:text-sm wm:font-semibold">{{ t.preview }}</h4>
    <dl class="wm:grid wm:grid-cols-[auto_1fr] wm:gap-x-3 wm:gap-y-1 wm:text-sm">
      <dt class="wm:font-medium">{{ t.community }}</dt>
      <dd>{{ community }}</dd>
      <dt class="wm:font-medium">{{ t.recipient }}</dt>
      <dd>{{ recipient }}</dd>
      <dt class="wm:font-medium">{{ t.language }}</dt>
      <dd>{{ t.languages[language] }}</dd>
    </dl>
    <pre
      class="wm:rounded-md wm:border wm:border-default wm:p-3 wm:text-sm wm:whitespace-pre-wrap wm:wrap-anywhere"
      data-testid="outbox-bundle-preview-body"
      >{{ text }}</pre>
    <div>
      <h5 class="wm:mb-1 wm:text-sm wm:font-semibold">{{ t.attachments }}</h5>
      <pre
        v-if="attachmentText"
        class="wm:text-sm wm:whitespace-pre-wrap wm:wrap-anywhere"
        data-testid="outbox-bundle-preview-attachments"
        >{{ attachmentText }}</pre>
      <p v-else-if="!checking" class="wm:text-sm wm:text-muted">{{ noAttachments }}</p>
      <details v-if="attachmentPaths.length > 0" class="wm:mt-2 wm:text-sm">
        <summary class="wm:cursor-pointer">{{ t.originalPaths }}</summary>
        <ul class="wm:mt-1 wm:flex wm:flex-col wm:gap-1" data-testid="outbox-original-paths">
          <li v-for="path in attachmentPaths" :key="path" class="wm:wrap-anywhere">{{ path }}</li>
        </ul>
      </details>
    </div>
  </section>
</template>

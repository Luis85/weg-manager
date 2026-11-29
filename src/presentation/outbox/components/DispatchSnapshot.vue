<script setup lang="ts">
import { useMessages } from "../../shell";

defineProps<{
  text: string | undefined;
  versions: readonly { readonly language: "de" | "en"; readonly text: string }[];
  attachments: readonly string[];
}>();
const t = useMessages().outbox;
</script>

<template>
  <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3">
    <div v-if="text !== undefined">
      <h5 class="wm:mb-1 wm:text-sm wm:font-semibold">{{ t.dispatch.sentText }}</h5>
      <pre
        class="wm:text-sm wm:whitespace-pre-wrap wm:wrap-anywhere"
        data-testid="outbox-dispatch-text"
        >{{ text }}</pre>
    </div>
    <div v-for="version in versions" :key="version.language">
      <h5 class="wm:mb-1 wm:text-sm wm:font-semibold">{{ t.languages[version.language] }}</h5>
      <pre
        :lang="version.language"
        class="wm:text-sm wm:whitespace-pre-wrap wm:wrap-anywhere"
        :data-testid="`outbox-dispatch-text-${version.language}`"
        >{{ version.text }}</pre>
    </div>
    <section v-if="attachments.length > 0">
      <h5 class="wm:mb-1 wm:text-sm wm:font-semibold">{{ t.dispatch.approvedAttachments }}</h5>
      <ul class="wm:text-sm">
        <li v-for="path in attachments" :key="path" class="wm:wrap-anywhere">{{ path }}</li>
      </ul>
    </section>
  </div>
</template>

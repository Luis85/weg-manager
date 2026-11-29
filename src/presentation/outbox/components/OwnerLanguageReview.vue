<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useMessages } from "../../shell";

defineProps<{
  language: "de" | "en";
  text: string;
  checked: boolean;
  reviewDisabled: boolean;
  copyDisabled: boolean;
}>();
const emit = defineEmits<{ review: []; copy: [] }>();
const t = useMessages().outbox;
</script>

<template>
  <section
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-3"
    :aria-label="t.languages[language]"
  >
    <div class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2">
      <h5 class="wm:text-sm wm:font-semibold">{{ t.languages[language] }}</h5>
      <span
        role="status"
        class="wm:text-xs wm:text-muted"
        :data-testid="`outbox-owner-review-status-${language}`"
      >
        {{ checked ? t.owner.reviewed : t.owner.pending }}
      </span>
    </div>
    <pre
      :lang="language"
      class="wm:text-sm wm:whitespace-pre-wrap wm:wrap-anywhere"
      :data-testid="`outbox-owner-preview-${language}`"
      >{{ text }}</pre>
    <div class="wm:flex wm:flex-wrap wm:items-center wm:gap-2">
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="t.owner.reviewVersion(t.languages[language])"
        :aria-disabled="reviewDisabled ? 'true' : undefined"
        :data-testid="`outbox-owner-review-${language}`"
        @click="!reviewDisabled && emit('review')"
      />
      <UButton
        type="button"
        size="sm"
        :label="t.owner.copyVersion(t.languages[language])"
        :aria-disabled="copyDisabled ? 'true' : undefined"
        :data-testid="`outbox-owner-copy-${language}`"
        @click="!copyDisabled && emit('copy')"
      />
    </div>
  </section>
</template>

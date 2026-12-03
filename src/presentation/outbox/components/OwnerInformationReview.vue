<script setup lang="ts">
import { computed } from "vue";
import type { OwnerInformationPreview } from "../../../application/outbox";
import { canReviewOwnerInformation } from "../../../domain/outbox";
import { useMessages } from "../../shell";
import OwnerInformationDetails from "./OwnerInformationDetails.vue";
import OwnerLanguageReview from "./OwnerLanguageReview.vue";

type Language = "de" | "en";
const props = defineProps<{
  preview: OwnerInformationPreview;
  busy: boolean;
  copied: Language | undefined;
}>();
const emit = defineEmits<{
  review: [language: Language];
  copy: [language: Language];
  open: [path: string];
}>();
const t = useMessages().outbox;
const languages = ["de", "en"] as const;
const complete = computed(() => canReviewOwnerInformation(props.preview.content));
const copyDisabled = computed(
  () => props.busy || !complete.value || !languages.every((code) => props.preview.approvals[code]),
);
const cannotReview = (language: Language) =>
  props.busy || !complete.value || props.preview.approvals[language];
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-3" data-testid="outbox-owner-comparison">
    <p class="wm:text-sm wm:text-muted">{{ t.owner.reviewHint }}</p>
    <p v-if="!complete" class="wm:text-sm wm:text-warning">{{ t.owner.incomplete }}</p>
    <OwnerInformationDetails :content="preview.content" :busy="busy" @open="emit('open', $event)" />
    <div class="wm:grid wm:grid-cols-1 wm:gap-2 wm:@min-[640px]:grid-cols-2">
      <OwnerLanguageReview
        v-for="language in languages"
        :key="language"
        :language="language"
        :text="preview.content[`text_${language}`]"
        :checked="preview.approvals[language]"
        :review-disabled="cannotReview(language)"
        :copy-disabled="copyDisabled"
        @review="emit('review', language)"
        @copy="emit('copy', language)"
      />
    </div>
    <p v-if="copied" role="status" class="wm:text-sm wm:text-success">
      {{ t.owner.versionCopied(t.languages[copied]) }}
    </p>
  </div>
</template>

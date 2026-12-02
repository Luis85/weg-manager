<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";

defineProps<{
  text: string;
  germanReviewed: boolean;
  englishReviewed: boolean;
  pending: boolean;
  savedPath: string | undefined;
}>();
const emit = defineEmits<{
  review: [language: "germanReviewed" | "englishReviewed", approved: boolean];
  save: [];
}>();
const t = useMessages().outbox.quarterly;
const languages = [
  { test: "german", field: "germanReviewed", label: t.reviewGerman },
  { test: "english", field: "englishReviewed", label: t.reviewEnglish },
] as const;
</script>

<template>
  <section class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3">
    <h3 class="wm:text-base wm:font-semibold">{{ t.previewTitle }}</h3>
    <pre
      class="wm:rounded-md wm:border wm:border-default wm:p-3 wm:text-sm wm:whitespace-pre-wrap wm:wrap-anywhere"
      data-testid="quarterly-preview"
      v-text="text"
    />
    <template v-if="savedPath">
      <p role="status" class="wm:text-sm" data-testid="quarterly-saved">
        {{ t.saved }} <span class="wm:break-all">{{ savedPath }}</span>
      </p>
      <OpenNoteButton :path="savedPath" :name="t.title" />
    </template>
    <template v-else>
      <label
        v-for="{ test, field, label } in languages"
        :key="field"
        class="wm:flex wm:items-start wm:gap-2 wm:text-sm"
      >
        <input
          type="checkbox"
          :checked="$props[field]"
          :disabled="pending"
          :data-testid="`quarterly-review-${test}`"
          @change="emit('review', field, ($event.target as HTMLInputElement).checked)"
        />
        {{ label }}
      </label>
      <UButton
        type="button"
        class="wm:self-start"
        :label="t.save"
        :aria-disabled="pending || !germanReviewed || !englishReviewed ? 'true' : undefined"
        data-testid="quarterly-save"
        @click="emit('save')"
      />
    </template>
  </section>
</template>

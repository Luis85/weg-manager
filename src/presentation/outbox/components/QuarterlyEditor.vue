<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import UFormField from "@nuxt/ui/components/FormField.vue";
import UTextarea from "@nuxt/ui/components/Textarea.vue";
import { computed } from "vue";
import type { QuarterlyFact } from "../../../application/outbox";
import { useMessages } from "../../shell";
import OutboxChoiceList from "./OutboxChoiceList.vue";

const props = defineProps<{
  facts: readonly QuarterlyFact[];
  selection: readonly string[];
  german: string;
  english: string;
  invalid: boolean;
  pending: boolean;
}>();
const emit = defineEmits<{
  select: [ids: string[]];
  edit: [key: "german" | "english", text: string];
}>();
const t = useMessages().outbox.quarterly;
const languages = [
  { field: "german", lang: "de" },
  { field: "english", lang: "en" },
] as const;
const items = computed(() =>
  props.facts.map(({ id, occurredOn, text, carryover }) => ({
    id,
    title: carryover ? `${occurredOn} · ${t.carryover}` : occurredOn,
    detail: text,
  })),
);
</script>

<template>
  <p v-if="facts.length === 0" class="wm:text-sm wm:text-muted" data-testid="quarterly-empty">
    {{ t.noFacts }}
  </p>
  <template v-else>
    <OutboxChoiceList
      :items="items"
      :selected="selection"
      :label="t.facts"
      :error="false"
      test-id="quarterly-fact"
      @change="emit('select', $event)"
    />
    <p class="wm:text-sm wm:text-muted">{{ t.writing }}</p>
    <UFormField v-for="{ field, lang } in languages" :key="field" :label="t[field]">
      <UTextarea
        :lang="lang"
        :rows="4"
        class="wm:w-full"
        :model-value="props[field]"
        :data-testid="`quarterly-${field}`"
        @update:model-value="emit('edit', field, String($event))"
      />
    </UFormField>
    <p
      v-if="invalid"
      class="wm:text-sm wm:text-error"
      role="alert"
      tabindex="-1"
      data-testid="quarterly-selection-error"
    >
      {{ t.selectionRequired }}
    </p>
    <UButton
      type="submit"
      color="neutral"
      variant="outline"
      class="wm:self-start"
      :label="t.previewAction"
      :aria-disabled="pending ? 'true' : undefined"
      data-testid="quarterly-preview-action"
    />
  </template>
</template>

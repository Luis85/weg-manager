<script setup lang="ts">
import type { BundleLanguage } from "../../../domain/outbox";
import { useMessages } from "../../shell";

type Choices = {
  readonly languages: readonly BundleLanguage[];
  readonly document: boolean;
  readonly attachments: readonly string[];
};
defineProps<{
  languages: readonly BundleLanguage[];
  documentAvailable: boolean;
  attachments: readonly { readonly name: string; readonly path: string }[];
  selected: Choices;
  busy: boolean;
}>();
const emit = defineEmits<{
  languages: [value: Choices["languages"]];
  document: [value: Choices["document"]];
  attachments: [value: Choices["attachments"]];
}>();
const t = useMessages().google;
const checked = (event: Event) => (event.target as HTMLInputElement).checked;
const toggle = <V extends string>(selected: readonly V[], value: V, event: Event): readonly V[] =>
  checked(event) ? [...selected, value] : selected.filter((item) => item !== value);
</script>

<template>
  <fieldset v-if="languages.length" :disabled="busy" class="wm:flex wm:flex-col wm:gap-1">
    <legend class="wm:text-sm wm:font-medium">{{ t.languages }}</legend>
    <label v-for="language in languages" :key="language" class="wm:flex wm:items-center wm:gap-2">
      <input
        type="checkbox"
        :checked="selected.languages.includes(language)"
        :data-testid="`google-language-${language}`"
        @change="emit('languages', toggle(selected.languages, language, $event))"
      />
      {{ t.language[language] }}
    </label>
  </fieldset>
  <label v-if="documentAvailable" class="wm:flex wm:items-center wm:gap-2 wm:text-sm">
    <input
      type="checkbox"
      :checked="selected.document"
      :disabled="busy"
      data-testid="google-document"
      @change="emit('document', checked($event))"
    />
    {{ t.document }}
  </label>
  <fieldset v-if="attachments.length" :disabled="busy" class="wm:flex wm:flex-col wm:gap-1">
    <legend class="wm:text-sm wm:font-medium">{{ t.attachments }}</legend>
    <label
      v-for="file in attachments"
      :key="file.path"
      class="wm:flex wm:items-center wm:gap-2 wm:text-sm wm:wrap-anywhere"
    >
      <input
        type="checkbox"
        :checked="selected.attachments.includes(file.path)"
        data-testid="google-attachment"
        @change="emit('attachments', toggle(selected.attachments, file.path, $event))"
      />
      {{ file.name }}
    </label>
  </fieldset>
</template>

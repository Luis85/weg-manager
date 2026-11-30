<script setup lang="ts">
import type { MessageBundlePreview } from "../../../application/outbox";
import type { UserMessage } from "../../../application/shell";
import { ErrorNotice, useMessages } from "../../shell";
import AttachmentDisclosure from "./AttachmentDisclosure.vue";

const props = defineProps<{
  choices: MessageBundlePreview["attachments"];
  selected: readonly string[];
  loading: boolean;
  available: boolean;
  message: UserMessage | undefined;
  busy: boolean;
}>();
const emit = defineEmits<{ change: [paths: string[]] }>();
const t = useMessages().outbox;
const toggle = (item: MessageBundlePreview["attachments"][number], event: Event) => {
  if (props.busy || props.loading || item.disclosure !== undefined) return;
  const checked = (event.target as HTMLInputElement).checked;
  emit(
    "change",
    checked ? [...props.selected, item.path] : props.selected.filter((path) => path !== item.path),
  );
};
</script>

<template>
  <fieldset class="wm:flex wm:flex-col wm:gap-2">
    <legend class="wm:text-sm wm:font-medium">{{ t.disclosureTitle }}</legend>
    <p v-if="loading" role="status" class="wm:text-sm wm:text-muted">{{ t.disclosureLoading }}</p>
    <ErrorNotice v-else-if="message" :message="message" />
    <p v-else-if="!available" role="status" class="wm:text-sm wm:text-warning">
      {{ t.disclosureUnavailable }}
    </p>
    <ul v-else class="wm:flex wm:flex-col wm:gap-2">
      <li v-for="item in choices" :key="item.path" class="wm:flex wm:flex-col wm:gap-1 wm:text-sm">
        <label v-if="item.disclosure === undefined" class="wm:flex wm:items-center wm:gap-2">
          <input
            type="checkbox"
            :checked="selected.includes(item.path)"
            :value="item.path"
            :disabled="busy"
            data-testid="outbox-attachment-copy-choice"
            @change="toggle(item, $event)"
          />
          <span class="wm:wrap-anywhere">{{ item.path }}</span>
        </label>
        <div v-else class="wm:flex wm:flex-col wm:gap-1 wm:wrap-anywhere">
          <span>{{ item.path }}</span>
          <AttachmentDisclosure :reason="item.disclosure" />
        </div>
      </li>
    </ul>
  </fieldset>
</template>

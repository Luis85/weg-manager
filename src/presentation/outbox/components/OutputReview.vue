<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import type { Note } from "../../../application/notes";
import type { OutputPreview } from "../../../application/outbox";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";
import OutputPackageAction from "./OutputPackageAction.vue";

defineProps<{
  preview: OutputPreview;
  confirmed: boolean;
  saved: Note | undefined;
  busy: boolean;
  copied: boolean;
}>();
const emit = defineEmits<{ confirm: [value: boolean]; save: []; copy: [] }>();
const t = useMessages().outbox.output;
</script>

<template>
  <section class="wm:flex wm:flex-col wm:gap-3" data-testid="output-preview">
    <h3 class="wm:text-base wm:font-semibold">{{ t.preview }}</h3>
    <dl class="wm:grid wm:grid-cols-[auto_1fr] wm:gap-x-3 wm:gap-y-1 wm:text-sm">
      <dt class="wm:font-medium">{{ t.labels.community }}</dt>
      <dd>{{ preview.communityLabel }}</dd>
      <dt class="wm:font-medium">{{ t.labels.recipient }}</dt>
      <dd>{{ preview.recipientLabel }}</dd>
      <dt class="wm:font-medium">{{ t.labels.asOf }}</dt>
      <dd>{{ preview.asOf }}</dd>
    </dl>
    <h4 class="wm:text-sm wm:font-semibold">{{ t.previewText }}</h4>
    <pre
      class="wm:whitespace-pre-wrap wm:wrap-anywhere wm:rounded-md wm:border wm:border-default wm:p-3 wm:text-sm"
      data-testid="output-preview-body"
      v-text="preview.text"
    />
    <div class="wm:flex wm:flex-col wm:gap-1" data-testid="output-preview-attachments">
      <h4 class="wm:text-sm wm:font-semibold">{{ t.selectedAttachments }}</h4>
      <ul v-if="preview.attachments.length > 0" class="wm:flex wm:flex-col wm:gap-1 wm:text-sm">
        <li
          v-for="attachment in preview.attachments"
          :key="attachment.path"
          class="wm:wrap-anywhere"
        >
          {{ attachment.name }}
          <span class="wm:block wm:text-xs wm:text-muted">{{ attachment.path }}</span>
        </li>
      </ul>
      <p v-else class="wm:text-sm wm:text-muted">{{ t.noSelectedAttachments }}</p>
    </div>
    <template v-if="saved">
      <p role="status" class="wm:text-sm" data-testid="output-saved">
        {{ copied ? t.copied : t.saved }}
      </p>
      <div class="wm:flex wm:flex-wrap wm:gap-2">
        <OpenNoteButton :path="saved.path" :name="t.labels.title" />
        <UButton
          type="button"
          :label="t.copy"
          :aria-disabled="busy ? 'true' : undefined"
          data-testid="output-copy"
          @click="emit('copy')"
        />
      </div>
      <OutputPackageAction
        :key="preview.id"
        :output-id="preview.id"
        :audience="preview.request.audience.kind"
        :busy="busy"
      />
    </template>
    <template v-else>
      <label class="wm:flex wm:items-start wm:gap-2 wm:text-sm wm:@max-[480px]:min-h-[44px]">
        <input
          type="checkbox"
          class="wm:shrink-0"
          :checked="confirmed"
          :disabled="busy"
          data-testid="output-confirm"
          @change="emit('confirm', ($event.target as HTMLInputElement).checked)"
        />
        {{ t.confirm }}
      </label>
      <UButton
        type="button"
        class="wm:self-start"
        :label="t.save"
        :aria-disabled="busy || !confirmed ? 'true' : undefined"
        data-testid="output-save"
        @click="emit('save')"
      />
    </template>
  </section>
</template>

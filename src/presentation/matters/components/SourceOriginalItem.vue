<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import {
  openSourceFile,
  type ClassifiedSourceItem,
  type Source,
} from "../../../application/matters";
import { ErrorNotice, useCommand, useMessages } from "../../shell";
import type { RetentionIntent } from "../private-content";
import PrivateContentAction from "./PrivateContentAction.vue";
import SourceClassificationItem from "./SourceClassificationItem.vue";

const props = defineProps<{
  file: {
    readonly path: string;
    readonly name: string;
    readonly missing: boolean;
    readonly image: string | undefined;
  };
  classification: ClassifiedSourceItem | undefined;
  source: Source;
  refreshing: boolean;
}>();
const emit = defineEmits<{ retentionReview: [intent: RetentionIntent] }>();
const t = useMessages().matters.sources;
const open = useCommand(openSourceFile);
const openOriginal = () => {
  if (!open.pending.value) void open.run(props.file.path);
};
</script>

<template>
  <li class="wm:flex wm:flex-col wm:gap-1" data-testid="source-file">
    <img
      v-if="file.image"
      :src="file.image"
      :alt="file.name"
      class="wm:max-h-48 wm:max-w-full wm:rounded-md wm:object-contain"
      data-testid="source-image"
    />
    <div class="wm:flex wm:flex-wrap wm:items-center wm:gap-2">
      <span class="wm:min-w-0 wm:font-mono wm:text-xs wm:wrap-anywhere">{{ file.path }}</span>
      <span
        v-if="file.missing"
        class="wm:text-xs wm:font-semibold wm:text-warning"
        data-testid="source-missing"
      >
        {{ t.missingFile }}
      </span>
      <UButton
        v-else
        type="button"
        size="xs"
        color="neutral"
        variant="outline"
        icon="i-lucide-external-link"
        :label="t.openFile"
        :aria-label="t.openFileLabel(file.name)"
        :aria-disabled="open.pending.value ? 'true' : undefined"
        data-testid="source-open"
        @click="openOriginal"
      />
    </div>
    <SourceClassificationItem
      v-if="classification"
      :source="source"
      :item="classification"
      :refreshing="refreshing"
      body=""
    />
    <div v-if="source.editable && !file.missing" class="wm:flex">
      <PrivateContentAction
        :target="{ kind: 'original', source, path: file.path }"
        @review="emit('retentionReview', $event)"
      />
    </div>
    <ErrorNotice v-if="open.message.value" :message="open.message.value" />
  </li>
</template>

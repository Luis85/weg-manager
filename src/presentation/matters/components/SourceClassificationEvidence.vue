<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import {
  openClassifiedOriginal,
  type ClassifiedSourceItem,
  type Source,
} from "../../../application/matters";
import { ErrorNotice, useCommand, useMessages } from "../../shell";

const props = defineProps<{ source: Source; item: ClassifiedSourceItem; body: string }>();
const emit = defineEmits<{ opened: [] }>();
const t = useMessages().matters.sources;
const open = useCommand(openClassifiedOriginal);
const openOriginal = async () => {
  if (open.pending.value) return;
  const result = await open.run(props.source, props.item);
  if (result._tag === "success") emit("opened");
};
</script>

<template>
  <div
    tabindex="-1"
    class="wm:flex wm:flex-col wm:items-start wm:gap-2"
    data-testid="source-classification-preview"
  >
    <p
      v-if="item.target.kind === 'text'"
      class="wm:text-sm wm:whitespace-pre-wrap wm:wrap-anywhere"
    >
      {{ body.trim() === "" ? t.noText : body }}
    </p>
    <template v-else>
      <p class="wm:font-mono wm:text-xs wm:wrap-anywhere">{{ item.target.path }}</p>
      <UButton
        type="button"
        size="xs"
        color="neutral"
        variant="outline"
        :label="t.classification.openProof"
        :aria-disabled="open.pending.value ? 'true' : undefined"
        data-testid="source-classification-open-original"
        @click="openOriginal"
      />
    </template>
    <ErrorNotice v-if="open.message.value" :message="open.message.value" />
  </div>
</template>

<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef } from "vue";
import {
  confirmSourceClassification,
  type ClassifiedSourceItem,
  type Source,
} from "../../../application/matters";
import { ErrorNotice, useCommand, useMessages } from "../../shell";
import SourceClassificationEvidence from "./SourceClassificationEvidence.vue";

const props = defineProps<{ source: Source; item: ClassifiedSourceItem; body: string }>();
const emit = defineEmits<{ saved: []; cancel: [] }>();
const t = useMessages().matters.sources.classification;
const command = useCommand(confirmSourceClassification);
const opened = shallowRef(false);
const blocked = computed(
  () => command.pending.value || (props.item.target.kind === "original" && !opened.value),
);
const save = async () => {
  if (blocked.value) return;
  const result = await command.run(props.source, props.item);
  if (result._tag === "success") emit("saved");
};
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-2">
    <p class="wm:text-sm">{{ t.privacyNote }}</p>
    <SourceClassificationEvidence
      :source="source"
      :item="item"
      :body="body"
      @opened="opened = true"
    />
    <ErrorNotice v-if="command.message.value" :message="command.message.value" />
    <div class="wm:flex wm:flex-wrap wm:justify-end wm:gap-2">
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="t.cancel"
        :aria-disabled="command.pending.value ? 'true' : undefined"
        @click="!command.pending.value && emit('cancel')"
      />
      <UButton
        type="button"
        size="sm"
        :label="t.confirm"
        :aria-disabled="blocked ? 'true' : undefined"
        data-testid="source-sharing-confirm"
        @click="save"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { shallowRef } from "vue";
import { saveFileContracts } from "../../../application/notes";
import { ErrorNotice, useCommand, useMessages } from "../../shell";

const t = useMessages().notes.fileContracts;
const { run, pending, message } = useCommand(saveFileContracts);
const saved = shallowRef<string>();

const save = async () => {
  if (pending.value) return;
  saved.value = undefined;
  const result = await run();
  if (result._tag === "success") saved.value = result.value.path;
};
</script>

<template>
  <section class="wm:flex wm:flex-col wm:items-start wm:gap-1">
    <h3 class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
    <p class="wm:text-sm">{{ t.detail }}</p>
    <UButton
      type="button"
      size="sm"
      color="neutral"
      variant="outline"
      :label="t.save"
      :aria-disabled="pending ? 'true' : undefined"
      data-testid="help-file-contracts-save"
      @click="save"
    />
    <ErrorNotice v-if="message" :message="message" :handlers="{ retry: save }" />
    <div role="status" class="wm:text-sm">
      <p v-if="pending">{{ t.saving }}</p>
      <p v-else-if="saved" data-testid="help-file-contracts-saved">
        {{ t.saved }} <span class="wm:font-mono wm:wrap-anywhere">{{ saved }}</span>
      </p>
    </div>
  </section>
</template>

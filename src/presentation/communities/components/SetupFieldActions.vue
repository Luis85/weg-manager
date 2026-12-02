<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useMessages } from "../../shell";

defineProps<{ editing: boolean; pending: boolean; label: string }>();
const emit = defineEmits<{ back: []; more: [] }>();
const t = useMessages().communities;
</script>

<template>
  <div class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2">
    <div v-if="!editing" class="wm:flex wm:flex-col wm:items-start">
      <UButton
        type="button"
        color="neutral"
        variant="link"
        :label="t.setup.more"
        :aria-disabled="pending ? 'true' : undefined"
        data-testid="setup-add"
        @click="!pending && emit('more')"
      />
      <p class="wm:text-xs wm:text-muted">{{ t.setup.moreHint }}</p>
    </div>
    <UButton
      v-else
      type="button"
      color="neutral"
      variant="outline"
      :label="t.form.cancel"
      :aria-disabled="pending ? 'true' : undefined"
      @click="!pending && emit('back')"
    />
    <UButton
      type="submit"
      :label="label"
      :aria-disabled="pending ? 'true' : undefined"
      :data-testid="editing ? 'setup-save-details' : 'setup-review'"
    />
  </div>
</template>

<script setup lang="ts">
import { OpenNoteButton } from "../../notes";
defineProps<{
  facts: readonly { label: string; value: string }[];
  source: { label: string; path: string } | undefined;
}>();
</script>
<template>
  <dl class="wm:grid wm:gap-x-5 wm:gap-y-2 wm:sm:grid-cols-2 wm:text-sm">
    <div v-for="fact in facts" :key="fact.label">
      <dt class="wm:text-muted">{{ fact.label }}</dt>
      <dd class="wm:wrap-anywhere">{{ fact.value }}</dd>
    </div>
  </dl>
  <OpenNoteButton v-if="source" :name="source.label" :path="source.path" />
</template>

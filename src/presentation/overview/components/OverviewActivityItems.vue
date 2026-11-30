<script setup lang="ts">
import { OpenNoteButton } from "../../notes";

defineProps<{
  labelled: boolean;
  items: readonly {
    readonly id: string;
    readonly path: string;
    readonly title: string;
    readonly text: string;
    readonly facts: string;
  }[];
}>();
</script>

<template>
  <ol class="wm:flex wm:flex-col wm:gap-2">
    <li
      v-for="item in items"
      :key="item.id"
      class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2 wm:border-l-2 wm:border-default wm:pl-2"
      data-testid="overview-activity"
    >
      <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1 wm:wrap-anywhere">
        <component :is="labelled ? 'h5' : 'h4'" class="wm:text-sm wm:font-semibold">{{
          item.title
        }}</component>
        <p class="wm:text-sm">{{ item.text }}</p>
        <p class="wm:text-xs wm:text-muted">{{ item.facts }}</p>
      </div>
      <OpenNoteButton :path="item.path" :name="item.title" />
    </li>
  </ol>
</template>

<script setup lang="ts">
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";
import type { FollowUpArtifact } from "../follow-up-artifacts";

defineProps<{ items: readonly FollowUpArtifact[] }>();
const t = useMessages().week.followUp;
</script>

<template>
  <ul class="wm:flex wm:flex-col wm:gap-2">
    <li
      v-for="item in items"
      :key="item.path"
      class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2 wm:text-sm"
    >
      <span>
        {{ t[item.kind] }}
        <template v-if="item.title">· {{ item.title }}</template>
        <template v-if="item.state">· {{ t.states[item.state] }}</template>
      </span>
      <OpenNoteButton :path="item.path" :name="item.title ?? t[item.kind]" />
    </li>
  </ul>
</template>

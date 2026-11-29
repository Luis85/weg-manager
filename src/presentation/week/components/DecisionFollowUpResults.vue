<script setup lang="ts">
import { useTemplateRef, watch } from "vue";
import { ErrorNotice, useMessages } from "../../shell";
import type { FollowUpResult } from "../use-follow-up-batch";
import FollowUpArtifactList from "./FollowUpArtifactList.vue";

const props = defineProps<{ results: readonly FollowUpResult[] }>();
const t = useMessages().week.followUp;
const heading = useTemplateRef<HTMLElement>("heading");
watch(
  () => props.results,
  () => heading.value?.focus(),
  { flush: "post" },
);
</script>

<template>
  <section v-if="results.length > 0" class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.results">
    <h4 ref="heading" tabindex="-1" class="wm:text-sm wm:font-semibold">{{ t.results }}</h4>
    <div
      v-for="result in results"
      :key="result.id"
      data-testid="decision-follow-up-result"
      :data-outcome="result.outcome"
    >
      <p class="wm:text-sm wm:font-medium">{{ result.title }} · {{ t.outcomes[result.outcome] }}</p>
      <FollowUpArtifactList :items="result.artifacts" />
      <ErrorNotice v-if="result.error" :message="result.error" />
    </div>
  </section>
</template>

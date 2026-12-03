<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, shallowRef, useTemplateRef, watch } from "vue";
import { readOutputChoices } from "../../../application/outbox";
import { ErrorNotice, useMessages, useQuery, useRoute } from "../../shell";
import OutputEditor from "./OutputEditor.vue";
import OutputHandoffHistory from "./OutputHandoffHistory.vue";

const t = useMessages().outbox.output;
const route = useRoute();
const heading = useTemplateRef<HTMLHeadingElement>("heading");
const choices = useQuery(readOutputChoices);
const anchorId = computed(() => (route.value.name === "output" ? route.value.matterId : undefined));
const revision = shallowRef(0);
const load = () => {
  if (anchorId.value === undefined) return;
  revision.value += 1;
  void choices.run(anchorId.value);
  void nextTick(() => heading.value?.focus());
};
watch(anchorId, load, { immediate: true });
</script>

<template>
  <section
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4 wm:wrap-anywhere wm:@max-[480px]:[&_button]:min-h-[44px] wm:@max-[480px]:[&_button]:min-w-[44px]"
    data-testid="output-screen"
  >
    <h2 ref="heading" tabindex="-1" class="wm:text-lg wm:font-semibold">{{ t.open }}</h2>
    <p v-if="choices.pending.value" role="status" class="wm:text-sm wm:text-muted">
      {{ t.loading }}
    </p>
    <div v-if="choices.message.value" class="wm:flex wm:flex-col wm:items-start wm:gap-2">
      <ErrorNotice :message="choices.message.value" />
      <UButton type="button" color="neutral" variant="outline" :label="t.reload" @click="load" />
    </div>
    <OutputHandoffHistory v-if="anchorId" :key="anchorId" :anchor-id="anchorId" />
    <OutputEditor
      v-if="anchorId && choices.value.value"
      :key="revision"
      :anchor-id="anchorId"
      :choices="choices.value.value"
      @reload-choices="load"
    />
  </section>
</template>

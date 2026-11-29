<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef, watch } from "vue";
import { ownerInformationAttachments } from "../../../application/outbox";
import { ErrorNotice, useMessages, useQuery } from "../../shell";
import OutboxAttachments from "./OutboxAttachments.vue";

const props = defineProps<{
  community: string;
  matters: readonly string[];
  selected: readonly string[];
}>();
const emit = defineEmits<{ change: [paths: string[]] }>();
const t = useMessages().outbox.owner;
const query = useQuery(ownerInformationAttachments);
const choices = shallowRef<NonNullable<typeof query.value.value>>();
let generation = 0;
watch(
  [() => props.community, () => props.matters],
  () => {
    generation += 1;
    choices.value = undefined;
  },
  { flush: "sync" },
);
const blocked = computed(
  () => props.community === "" || props.matters.length === 0 || query.pending.value,
);
const refresh = async () => {
  if (blocked.value) return;
  const current = generation;
  const response = await query.run(props.community, props.matters);
  if (response._tag === "success" && current === generation) choices.value = response.value;
};
const outsideChoices = computed(() => {
  const listed = new Set(choices.value?.map(({ path }) => path) ?? []);
  return props.selected.filter((path) => !listed.has(path));
});
const remove = (path: string) =>
  emit(
    "change",
    props.selected.filter((item) => item !== path),
  );
</script>

<template>
  <section class="wm:flex wm:flex-col wm:items-start wm:gap-2" :aria-label="t.selectedOriginals">
    <UButton
      type="button"
      size="sm"
      color="neutral"
      variant="outline"
      :label="t.loadOriginals"
      :aria-disabled="blocked ? 'true' : undefined"
      data-testid="outbox-owner-load-originals"
      @click="refresh"
    />
    <ErrorNotice v-if="query.message.value" :message="query.message.value" />
    <OutboxAttachments
      v-if="choices"
      :choices="choices"
      :selected="selected"
      test-id="outbox-owner-attachment"
      @change="emit('change', $event)"
    />
    <ul v-if="outsideChoices.length > 0" class="wm:flex wm:flex-col wm:gap-2">
      <li
        v-for="path in outsideChoices"
        :key="path"
        class="wm:flex wm:flex-wrap wm:items-center wm:gap-2 wm:text-sm"
      >
        <span class="wm:wrap-anywhere">{{ path }}</span>
        <UButton
          type="button"
          size="xs"
          color="neutral"
          variant="outline"
          :label="t.removeAttachment"
          :aria-label="t.removeFor(path)"
          @click="remove(path)"
        />
      </li>
    </ul>
  </section>
</template>

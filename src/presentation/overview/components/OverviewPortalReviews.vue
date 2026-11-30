<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef, useTemplateRef, watch } from "vue";
import { readPortalReview, reviewPortalSource, type Source } from "../../../application/matters";
import { OpenNoteButton } from "../../notes";
import { useCommand, useMessages, useQuery } from "../../shell";
import OverviewPortalPreview from "./OverviewPortalPreview.vue";

const props = defineProps<{
  sources: readonly Source[];
  communityName: (id: string | undefined) => string;
  fallback: HTMLElement | null;
}>();
const t = useMessages().overview.coverage;
const heading = useTemplateRef<HTMLElement>("heading");
const review = useCommand(reviewPortalSource);
const read = useQuery(readPortalReview);
const active = shallowRef<Source>();
const attempted = shallowRef(false);
let trigger: HTMLElement | undefined;
const success = shallowRef("");
const rows = computed(() =>
  props.sources.map((source) => ({
    source,
    title: source.values.subject ?? source.fileName,
    available: source.editable && source.id !== undefined,
  })),
);
const isActive = (source: Source): boolean => {
  const shown = active.value;
  return (
    shown !== undefined &&
    shown.id === source.id &&
    shown.path === source.path &&
    shown.values.community_id === source.values.community_id
  );
};
watch(
  () => props.sources,
  (sources) => {
    const shown = active.value;
    if (shown === undefined || review.pending.value) return;
    const current = sources.find(isActive);
    if (
      current?.editable === true &&
      JSON.stringify(current.values) === JSON.stringify(shown.values)
    )
      return;
    active.value = undefined;
    props.fallback?.focus();
  },
);
const inspect = (source: Source, event: MouseEvent) => {
  if (review.pending.value) return;
  if (isActive(source)) return cancel();
  success.value = "";
  attempted.value = false;
  trigger = event.currentTarget as HTMLElement;
  active.value = source;
  void read.run(source);
};
const cancel = () => {
  if (review.pending.value) return;
  active.value = undefined;
  trigger?.focus();
};
const save = async (title: string) => {
  const source = active.value;
  const body = read.value.value;
  if (review.pending.value || source === undefined || body === undefined) return;
  attempted.value = true;
  const outcome = await review.run(source, body);
  if (outcome._tag !== "success") return;
  success.value = t.checkedPortal(title);
  active.value = undefined;
  const target = rows.value.length > 1 ? heading.value : props.fallback;
  target?.focus();
};
const currentMessage = computed(() =>
  attempted.value ? review.message.value : read.message.value,
);
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-2">
    <div role="status" class="wm:contents">
      <p v-if="success" class="wm:text-sm" data-testid="overview-portal-result">{{ success }}</p>
    </div>
    <h4
      ref="heading"
      tabindex="-1"
      :class="{ 'wm:sr-only': rows.length === 0 }"
      class="wm:text-sm wm:font-semibold"
    >
      {{ t.portals }}
    </h4>
    <ul v-if="rows.length > 0" class="wm:flex wm:flex-col wm:gap-2">
      <li
        v-for="row in rows"
        :key="row.source.path"
        class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2 wm:border-l-2 wm:border-warning wm:pl-2"
        data-testid="overview-portal-gap"
      >
        <div class="wm:flex wm:flex-col wm:gap-1">
          <p class="wm:text-sm wm:font-medium">{{ row.title }}</p>
          <p class="wm:text-xs wm:text-muted">
            {{ communityName(row.source.values.community_id) }}
          </p>
        </div>
        <div class="wm:flex wm:flex-wrap wm:gap-2">
          <OpenNoteButton :path="row.source.path" :name="row.title" />
          <UButton
            v-if="row.available"
            type="button"
            size="sm"
            :label="t.checkPortal"
            :aria-label="t.checkPortalFor(row.title)"
            :aria-disabled="review.pending.value ? 'true' : undefined"
            :aria-expanded="isActive(row.source)"
            data-testid="overview-portal-review"
            @click="inspect(row.source, $event)"
          />
        </div>
        <OverviewPortalPreview
          v-if="isActive(row.source)"
          :body="read.value.value"
          :loading="read.pending.value"
          :message="currentMessage"
          :saving="review.pending.value"
          @confirm="save(row.title)"
          @cancel="cancel"
        />
      </li>
    </ul>
  </div>
</template>

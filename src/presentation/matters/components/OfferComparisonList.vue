<script setup lang="ts">
import { computed } from "vue";
import type { OfferComparison, OfferComparisonRow } from "../../../application/matters";
import { useMessages } from "../../shell";
import OfferComparisonCard from "./OfferComparisonCard.vue";

const props = defineProps<{ comparison: OfferComparison; editing: boolean }>();
const emit = defineEmits<{
  revise: [row: OfferComparisonRow, event: MouseEvent];
  prefer: [row: OfferComparisonRow, event: MouseEvent];
}>();
const t = useMessages().matters.offers;
const current = computed(() => props.comparison.offers.filter((row) => !row.previous));
const previous = computed(() => props.comparison.offers.filter((row) => row.previous));
const groups = computed(() =>
  [
    { title: t.currentVersions, rows: current.value },
    { title: t.previousVersions, rows: previous.value },
  ].filter(({ rows }) => rows.length > 0),
);
const scopes = computed(
  () =>
    new Set(
      current.value.flatMap(({ values }) => (values.scope_version ? [values.scope_version] : [])),
    ),
);
const preferredReason = (row: OfferComparisonRow) => {
  const preference = props.comparison.preference;
  return preference?.id === row.id ? preference.reason : undefined;
};
</script>

<template>
  <p
    v-if="comparison.offers.length === 0"
    class="wm:text-sm wm:text-muted"
    data-testid="offer-empty"
  >
    {{ t.empty }}
  </p>
  <p v-if="scopes.size > 1" class="wm:text-sm" data-testid="offer-scope-difference">
    {{ t.scopeDifference }}
  </p>
  <p v-if="comparison.preference?.current === false" role="status" class="wm:text-sm">
    {{ t.preferredStale }}
  </p>
  <section
    v-for="group in groups"
    :key="group.title"
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2"
  >
    <h3 class="wm:text-sm wm:font-semibold">{{ group.title }}</h3>
    <div class="wm:grid wm:min-w-0 wm:gap-3 wm:sm:grid-cols-2 wm:xl:grid-cols-3">
      <OfferComparisonCard
        v-for="row in group.rows"
        :key="row.id"
        :row="row"
        :preference-reason="preferredReason(row)"
        :editing="editing"
        @revise="emit('revise', row, $event)"
        @prefer="emit('prefer', row, $event)"
      />
    </div>
  </section>
</template>

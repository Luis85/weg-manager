<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import { MATTERS } from "../../../application/matters";
import type { OverviewData } from "../../../application/overview";
import { useMessages, useNavigate } from "../../shell";
import OverviewActivityItems from "./OverviewActivityItems.vue";

const props = defineProps<{
  data: OverviewData;
  communityName: (id: string | undefined) => string;
  refreshing: boolean;
}>();
const catalog = useMessages();
const t = catalog.overview.activity;
const navigate = useNavigate();
const items = computed(() =>
  props.data.activity.map(({ matter, entry, period }) => {
    const title = matter.values.outcome ?? matter.fileName;
    const facts = [
      props.communityName(matter.values.community_id),
      catalog.matters.history.kinds[entry.kind],
      t.recorded(entry.recorded_on),
      entry.occurred_on === undefined ? undefined : t.occurred(entry.occurred_on),
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      id: `${matter.path}:${entry.id}`,
      path: matter.path,
      title,
      text: entry.text,
      facts,
      period,
    };
  }),
);
const empty = computed(() => !props.refreshing && items.value.length === 0);
const groups = computed(() =>
  [
    { key: "after-handover", title: t.afterHandover, testId: "handover-activity-after" },
    { key: "on-handover-day", title: t.sameDay, testId: "handover-activity-same-day" },
    { key: "recent", title: "", testId: undefined },
  ]
    .map((group) => ({
      ...group,
      items: items.value.filter(({ period }) => period === group.key),
    }))
    .filter((group) => group.items.length > 0),
);
</script>

<template>
  <section :aria-label="t.title" class="wm:flex wm:flex-col wm:gap-2">
    <h3 class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
    <p class="wm:text-xs wm:text-muted">{{ t.period(data.activitySince, data.today) }}</p>
    <div v-if="empty" class="wm:flex wm:flex-col wm:items-start wm:gap-2">
      <p class="wm:text-sm wm:text-muted">{{ t.empty }}</p>
      <UButton
        type="button"
        size="sm"
        variant="outline"
        color="neutral"
        :label="catalog.overview.firstSteps.matters"
        @click="navigate(MATTERS)"
      />
    </div>
    <div
      v-for="group in groups"
      :key="group.key"
      :data-testid="group.testId"
      class="wm:flex wm:flex-col wm:gap-2"
    >
      <h4 v-if="group.title" class="wm:text-sm wm:font-semibold">{{ group.title }}</h4>
      <OverviewActivityItems :items="group.items" :labelled="group.title !== ''" />
    </div>
  </section>
</template>

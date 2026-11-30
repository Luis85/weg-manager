<script setup lang="ts">
import { computed } from "vue";
import type { OverviewData } from "../../../application/overview";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";

const props = defineProps<{
  data: OverviewData;
  communityName: (id: string | undefined) => string;
  refreshing: boolean;
}>();
const catalog = useMessages();
const t = catalog.overview.activity;
const items = computed(() =>
  props.data.activity.map(({ matter, entry }) => {
    const title = matter.values.outcome ?? matter.fileName;
    const facts = [
      props.communityName(matter.values.community_id),
      catalog.matters.history.kinds[entry.kind],
      t.recorded(entry.recorded_on),
      entry.occurred_on === undefined ? undefined : t.occurred(entry.occurred_on),
    ]
      .filter(Boolean)
      .join(" · ");
    return { id: `${matter.path}:${entry.id}`, path: matter.path, title, text: entry.text, facts };
  }),
);
const empty = computed(() => !props.refreshing && items.value.length === 0);
</script>

<template>
  <section :aria-label="t.title" class="wm:flex wm:flex-col wm:gap-2">
    <h3 class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
    <p class="wm:text-xs wm:text-muted">{{ t.period(data.activitySince, data.today) }}</p>
    <p v-if="empty" class="wm:text-sm wm:text-muted">{{ t.empty }}</p>
    <ol v-if="items.length > 0" class="wm:flex wm:flex-col wm:gap-2">
      <li
        v-for="item in items"
        :key="item.id"
        class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2 wm:border-l-2 wm:border-default wm:pl-2"
        data-testid="overview-activity"
      >
        <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1 wm:wrap-anywhere">
          <h4 class="wm:text-sm wm:font-semibold">{{ item.title }}</h4>
          <p class="wm:text-sm">{{ item.text }}</p>
          <p class="wm:text-xs wm:text-muted">{{ item.facts }}</p>
        </div>
        <OpenNoteButton :path="item.path" :name="item.title" />
      </li>
    </ol>
  </section>
</template>

<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, useTemplateRef } from "vue";
import { MATTERS, type Matter, type Source } from "../../../application/matters";
import type { OverviewData } from "../../../application/overview";
import { OpenNoteButton } from "../../notes";
import { WeekHint, useMessages, useNavigate } from "../../shell";
import OverviewPortalReviews from "./OverviewPortalReviews.vue";

const props = defineProps<{
  coverage: OverviewData["coverage"];
  communityName: (id: string | undefined) => string;
  refreshing: boolean;
}>();
const catalog = useMessages();
const t = catalog.overview.coverage;
const navigate = useNavigate();
const heading = useTemplateRef<HTMLElement>("heading");
const matterLink = (matter: Matter, reason?: string) => ({
  title: matter.values.outcome ?? matter.fileName,
  path: matter.path,
  details: [props.communityName(matter.values.community_id), reason].filter(Boolean).join(" · "),
});
const sourceLink = (source: Source) => ({
  title: source.values.subject ?? source.fileName,
  path: source.path,
  details: props.communityName(source.values.community_id),
});
const groups = computed(() =>
  [
    {
      title: t.unknownSources,
      entries: props.coverage.unknownMatterSources.map((matter) => matterLink(matter)),
    },
    { title: t.unlinkedSources, entries: props.coverage.unlinkedSources.map(sourceLink) },
    {
      title: t.historyGaps,
      entries: props.coverage.historyGaps.map(({ matter, reason }) =>
        matterLink(matter, t.historyReasons[reason]),
      ),
    },
  ].filter(({ entries }) => entries.length > 0),
);
const summary = computed(() => {
  if (props.coverage.indexUnavailable) return t.unavailable;
  if (props.coverage.state === "incomplete") return t.incomplete;
  return props.refreshing || props.coverage.state === "loading" ? "" : t.known;
});
const empty = computed(
  () =>
    !props.refreshing &&
    !props.coverage.indexUnavailable &&
    props.coverage.state === "known" &&
    groups.value.length === 0 &&
    props.coverage.unreviewedPortalSources.length === 0,
);
</script>

<template>
  <section
    class="wm:flex wm:flex-col wm:gap-2"
    :aria-label="t.title"
    data-testid="overview-coverage"
  >
    <h3 ref="heading" tabindex="-1" class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
    <WeekHint step="intake" :focus-after-dismiss="heading" />
    <p v-if="summary" class="wm:text-sm" data-testid="overview-coverage-status">{{ summary }}</p>
    <UButton
      v-if="empty"
      type="button"
      size="sm"
      variant="outline"
      color="neutral"
      class="wm:self-start"
      :label="catalog.overview.firstSteps.matters"
      @click="navigate(MATTERS)"
    />
    <OverviewPortalReviews
      :sources="coverage.unreviewedPortalSources"
      :community-name="communityName"
      :fallback="heading"
    />
    <div v-for="group in groups" :key="group.title" class="wm:flex wm:flex-col wm:gap-1">
      <h4 class="wm:text-sm wm:font-semibold">{{ group.title }}</h4>
      <ul class="wm:flex wm:flex-col wm:gap-1">
        <li
          v-for="entry in group.entries"
          :key="entry.path"
          class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2 wm:border-l-2 wm:border-default wm:pl-2"
          data-testid="overview-evidence-gap"
        >
          <div class="wm:flex wm:flex-col">
            <p class="wm:text-sm">{{ entry.title }}</p>
            <p class="wm:text-xs wm:text-muted">{{ entry.details }}</p>
          </div>
          <OpenNoteButton :path="entry.path" :name="entry.title" />
        </li>
      </ul>
    </div>
  </section>
</template>

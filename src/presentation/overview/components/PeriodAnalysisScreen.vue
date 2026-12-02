<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, shallowRef, useTemplateRef, watch } from "vue";
import { communityList, communityListChanges } from "../../../application/communities";
import type { AppError } from "../../../application/errors";
import {
  matterList,
  matterListChanges,
  sourceList,
  sourceListChanges,
} from "../../../application/matters";
import { readPeriodAnalysis, type AnalysisChoice } from "../../../application/overview";
import { today, todayChanges, type UserMessage } from "../../../application/shell";
import { selectableIds } from "../../../domain/communities";
import { ErrorNotice, useAppEvents, useMessages, useQuery, useStream } from "../../shell";
import PeriodAnalysisResults from "./PeriodAnalysisResults.vue";
import PeriodAnalysisScopeForm from "./PeriodAnalysisScopeForm.vue";

type Scope = Omit<Parameters<typeof readPeriodAnalysis>[0], "choices">;

const t = useMessages().overview.analysis;
const currentDay = useStream(today, todayChanges);
const communities = useStream(communityList, communityListChanges);
const matters = useStream(matterList, matterListChanges);
const sources = useStream(sourceList, sourceListChanges);
const communityOptions = computed(() => {
  const records = communities.value.records;
  const byId = new Map(records.map((row) => [row.id, row]));
  const options = selectableIds(records).map((id) => {
    const row = byId.get(id);
    return { value: id, label: row?.values.name ?? row?.fileName ?? id };
  });
  return [{ value: "", label: t.chooseCommunity }, ...options];
});

const query = useQuery(readPeriodAnalysis);
const requested = shallowRef<Scope>();
const displayed = shallowRef<typeof query.value.value>();
const selected = shallowRef<readonly AnalysisChoice[]>([]);
const message = shallowRef<UserMessage>();
const pairsCleared = shallowRef(false);
const pending = computed(() => requested.value !== undefined && query.pending.value);
const resultsHeading = useTemplateRef<HTMLElement>("resultsHeading");
const resultsRegion = useTemplateRef<HTMLElement>("resultsRegion");
let revision = 0;

const isStaleChoice = (error: AppError) =>
  error._tag === "InvalidPeriodAnalysisError" && error.reason === "choice";
const load = async (
  scope: Scope,
  choices: readonly AnalysisChoice[] = [],
  focus = false,
): Promise<void> => {
  const version = ++revision;
  requested.value = scope;
  selected.value = choices;
  message.value = undefined;
  const outcome = await query.run({ ...scope, choices });
  if (version !== revision) return;
  if (outcome._tag === "success") {
    displayed.value = outcome.value;
    if (focus) {
      await nextTick();
      resultsHeading.value?.focus();
    }
    return;
  }

  displayed.value = undefined;
  selected.value = [];
  if (outcome._tag !== "failure") return;
  if (choices.length > 0 && isStaleChoice(outcome.error)) {
    pairsCleared.value = true;
    await load(scope, [], focus);
    return;
  }
  message.value = outcome.message;
};

const changeScope = () => {
  revision += 1;
  requested.value = undefined;
  displayed.value = undefined;
  selected.value = [];
  message.value = undefined;
  pairsCleared.value = false;
};

const refreshScope = () => {
  const scope = requested.value;
  if (scope === undefined) return;
  const region = resultsRegion.value;
  const focus = region?.contains(region.ownerDocument.activeElement) ?? false;
  if (selected.value.length > 0) pairsCleared.value = true;
  displayed.value = undefined;
  selected.value = [];
  void load(scope, [], focus);
};
watch([communities, matters, sources], refreshScope);
useAppEvents((event) => {
  if (event._tag !== "FileModified") return;
  const communityId = requested.value?.communityId;
  const tracked = [matters.value.records, sources.value.records].some((records) =>
    records.some((row) => row.path === event.path && row.values.community_id === communityId),
  );
  if (tracked) refreshScope();
});

const analyze = (scope: Scope) => {
  pairsCleared.value = false;
  void load(scope, [], true);
};
const applyPair = (pair: AnalysisChoice) => {
  const scope = requested.value;
  if (scope === undefined || pending.value) return;
  pairsCleared.value = false;
  void load(scope, [...selected.value, pair], true);
};
const clearPairs = () => {
  const scope = requested.value;
  if (scope === undefined || pending.value) return;
  void load(scope, [], true);
};
</script>

<template>
  <section class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4" data-testid="period-analysis-screen">
    <header>
      <h2 class="wm:text-lg wm:font-semibold">{{ t.title }}</h2>
      <p class="wm:text-sm wm:text-muted">{{ t.scope }}</p>
    </header>
    <PeriodAnalysisScopeForm
      :day="currentDay"
      :pending="pending"
      :communities="communityOptions"
      @analyze="analyze"
      @change="changeScope"
    />

    <ErrorNotice v-if="message" :message="message" />
    <p v-if="pending" role="status" class="wm:text-sm wm:text-muted">{{ t.loading }}</p>
    <p
      v-if="pairsCleared"
      role="status"
      class="wm:text-sm wm:text-muted"
      data-testid="period-analysis-pairs-cleared"
    >
      {{ t.pairsCleared }}
    </p>
    <section
      v-if="displayed"
      ref="resultsRegion"
      class="wm:flex wm:min-w-0 wm:flex-col wm:items-start wm:gap-3"
      data-testid="period-analysis-results"
      :aria-busy="pending ? 'true' : undefined"
    >
      <h2 ref="resultsHeading" tabindex="-1" class="wm:text-lg wm:font-semibold">
        {{ t.results }}
      </h2>
      <UButton
        v-if="selected.length > 0"
        type="button"
        color="neutral"
        variant="outline"
        size="sm"
        :label="t.clearPairs"
        :aria-disabled="pending ? 'true' : undefined"
        @click="clearPairs"
      />
      <PeriodAnalysisResults
        class="wm:w-full"
        :rows="displayed.rows"
        :candidates="displayed.candidates"
        :gaps="displayed.gaps"
        :pending="pending"
        @apply="applyPair"
      />
    </section>
  </section>
</template>

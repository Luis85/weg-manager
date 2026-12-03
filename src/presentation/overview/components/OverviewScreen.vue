<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useTemplateRef, watch } from "vue";
import { PERIOD_ANALYSIS } from "../../../application/overview";
import { WEEK } from "../../../application/week";
import { ErrorNotice, useHistory, useNavigate } from "../../shell";
import { HandoverPanel } from "../../week";
import { useFirstSteps } from "../use-first-steps";
import { useOverview } from "../use-overview";
import FirstSteps from "./FirstSteps.vue";
import OverviewActivity from "./OverviewActivity.vue";
import OverviewCases from "./OverviewCases.vue";
import OverviewCoverage from "./OverviewCoverage.vue";

const navigate = useNavigate();
const nextRoute = useHistory().forwardRoute.value;
let returningTo = nextRoute?.name === "matters" ? nextRoute.matterId : undefined;
const takeReturnTarget = () => {
  const id = returningTo;
  returningTo = undefined;
  return id;
};
const {
  t,
  data,
  message,
  scope,
  scopeName,
  communityName,
  retry,
  refreshing,
  communities,
  matters,
} = useOverview();
watch(
  scope,
  () => {
    returningTo = undefined;
  },
  { flush: "sync" },
);
const { progress, hidden, hide, openMatter, openManager } = useFirstSteps(
  () => communities.value,
  () => matters.value,
  () => scope.value,
);
const heading = useTemplateRef<HTMLElement>("heading");
const dismiss = () => {
  heading.value?.focus();
  void hide.run();
};
</script>

<template>
  <div
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-5 wm:wrap-anywhere wm:@max-[480px]:[&_button]:min-h-[44px] wm:@max-[480px]:[&_button]:min-w-[44px]"
    data-testid="overview-screen"
  >
    <header class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2">
      <div class="wm:flex wm:flex-col wm:gap-1">
        <h2 ref="heading" tabindex="-1" class="wm:text-lg wm:font-semibold">{{ t.route }}</h2>
        <p class="wm:text-sm wm:text-muted" data-testid="overview-scope">{{ scopeName }}</p>
        <p v-if="data" class="wm:text-sm" data-testid="overview-next-week">
          {{ t.nextWeek(data.nextWeek) }}
        </p>
      </div>
      <div class="wm:flex wm:flex-wrap wm:gap-2">
        <UButton
          type="button"
          color="neutral"
          variant="outline"
          size="sm"
          :label="t.analysis.title"
          data-testid="period-analysis-open"
          @click="navigate(PERIOD_ANALYSIS)"
        />
        <UButton
          type="button"
          color="neutral"
          variant="outline"
          size="sm"
          :label="t.openWeek"
          data-testid="overview-open-week"
          @click="navigate(WEEK)"
        />
      </div>
    </header>
    <FirstSteps
      v-if="progress && !hidden"
      :matter-done="progress.matterDone"
      :manager-done="progress.managerDone"
      :selected-manager="progress.selectedManager"
      :community-name="communityName(progress.community)"
      @matter="openMatter(true)"
      @manager="openManager"
      @dismiss="dismiss"
    />
    <div v-if="message" class="wm:flex wm:flex-col wm:items-start wm:gap-2">
      <ErrorNotice :message="message" />
      <UButton type="button" size="sm" :label="t.retry" @click="retry" />
    </div>
    <p v-else-if="refreshing || !data" role="status" class="wm:text-sm wm:text-muted">
      {{ t.loading }}
    </p>
    <template v-if="data">
      <OverviewCases
        :data="data"
        :community-name="communityName"
        :refreshing="refreshing"
        :take-return-target="takeReturnTarget"
        @create="openMatter(false)"
      />
      <HandoverPanel
        :current="data.handover"
        :scope="scope"
        :loading="refreshing"
        :unavailable="data.handoverUnavailable"
        :matters="matters.records"
        :community-name="communityName"
        empty-id="overview-no-handover"
      >
        <template #empty-action>
          <p class="wm:text-sm wm:text-muted">{{ t.firstSteps.handoverHelp }}</p>
          <UButton
            type="button"
            size="sm"
            variant="outline"
            color="neutral"
            class="wm:self-start"
            :label="t.firstSteps.handover"
            @click="navigate(WEEK)"
          />
        </template>
      </HandoverPanel>
      <OverviewCoverage
        :coverage="data.coverage"
        :community-name="communityName"
        :refreshing="refreshing"
      />
      <OverviewActivity :data="data" :community-name="communityName" :refreshing="refreshing" />
    </template>
  </div>
</template>

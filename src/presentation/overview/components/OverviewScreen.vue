<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { WEEK } from "../../../application/week";
import { ErrorNotice, useNavigate } from "../../shell";
import { HandoverPanel } from "../../week";
import { useOverview } from "../use-overview";
import OverviewActivity from "./OverviewActivity.vue";
import OverviewCases from "./OverviewCases.vue";
import OverviewCoverage from "./OverviewCoverage.vue";

const navigate = useNavigate();
const { t, data, message, scope, scopeName, communityName, retry, refreshing, matters } =
  useOverview();
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-5" data-testid="overview-screen">
    <header class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2">
      <div class="wm:flex wm:flex-col wm:gap-1">
        <h2 class="wm:text-lg wm:font-semibold">{{ t.route }}</h2>
        <p class="wm:text-sm wm:text-muted" data-testid="overview-scope">{{ scopeName }}</p>
        <p v-if="data" class="wm:text-sm" data-testid="overview-next-week">
          {{ t.nextWeek(data.nextWeek) }}
        </p>
      </div>
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        size="sm"
        :label="t.openWeek"
        data-testid="overview-open-week"
        @click="navigate(WEEK)"
      />
    </header>
    <div v-if="message" class="wm:flex wm:flex-col wm:items-start wm:gap-2">
      <ErrorNotice :message="message" />
      <UButton type="button" size="sm" :label="t.retry" @click="retry" />
    </div>
    <p v-else-if="refreshing || !data" role="status" class="wm:text-sm wm:text-muted">
      {{ t.loading }}
    </p>
    <template v-if="data">
      <OverviewCases :data="data" :community-name="communityName" :refreshing="refreshing" />
      <HandoverPanel
        :current="data.handover"
        :scope="scope"
        :loading="refreshing"
        :unavailable="data.handoverUnavailable"
        :matters="matters.records"
        :community-name="communityName"
        empty-id="overview-no-handover"
      />
      <OverviewCoverage
        :coverage="data.coverage"
        :community-name="communityName"
        :refreshing="refreshing"
      />
      <OverviewActivity :data="data" :community-name="communityName" :refreshing="refreshing" />
    </template>
  </div>
</template>

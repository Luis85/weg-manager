<script setup lang="ts">
import { shallowRef, watch } from "vue";
import { describeError } from "../../../application/user-messages";
import { ChoiceField } from "../../notes";
import { ErrorNotice, useMessages } from "../../shell";
import { useReportCommunityOptions } from "../use-report-community-options";
import AgendaEditor from "./AgendaEditor.vue";

const messages = useMessages();
const t = messages.outbox.agenda;
const { state: communities, options } = useReportCommunityOptions(t.chooseCommunity);
const community = shallowRef("");
const saving = shallowRef(false);
watch(options, (next) => {
  if (next.some(({ value }) => value === community.value)) return;
  community.value = "";
  saving.value = false;
});
</script>

<template>
  <section class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4" data-testid="agenda-screen">
    <h2 class="wm:text-lg wm:font-semibold">{{ t.title }}</h2>
    <p class="wm:text-sm wm:text-muted">{{ t.purpose }}</p>
    <ErrorNotice
      v-if="communities.failure"
      :message="describeError(communities.failure, messages)"
    />
    <p v-else-if="communities.ready && options.length === 1" class="wm:text-sm wm:text-muted">
      {{ t.noCommunity }}
    </p>
    <ChoiceField
      v-if="options.length > 1"
      :label="t.community"
      :value="community"
      :options="options"
      :error="false"
      :disabled="saving"
      test-id="agenda-community"
      @change="community = $event"
    />
    <AgendaEditor
      v-if="community"
      :key="community"
      :community-id="community"
      @saving="saving = $event"
    />
  </section>
</template>

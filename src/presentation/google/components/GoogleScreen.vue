<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { onMounted, shallowRef, useTemplateRef } from "vue";
import { communityList, communityListChanges } from "../../../application/communities";
import { googleAttempts, type GoogleAttempt } from "../../../application/google";
import { ErrorNotice, useMessages, useQuery, useStream } from "../../shell";
import GoogleConnection from "./GoogleConnection.vue";
import GoogleResult from "./GoogleResult.vue";

const t = useMessages().google;
const heading = useTemplateRef<HTMLHeadingElement>("heading");
const history = useQuery(() => googleAttempts);
const attempts = shallowRef<readonly GoogleAttempt[]>();
const communities = useStream(communityList, communityListChanges);
const community = (id: string) =>
  communities.value.records.find((row) => row.id === id)?.values.name;
const refreshHistory = async () => {
  const result = await history.run();
  if (result._tag === "success") attempts.value = result.value;
};
onMounted(() => {
  heading.value?.focus();
  void refreshHistory();
});
</script>

<template>
  <section class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4" data-testid="google-screen">
    <h2 ref="heading" tabindex="-1" class="wm:text-lg wm:font-semibold">{{ t.title }}</h2>
    <GoogleConnection />
    <section class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2">
      <div class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2">
        <h3 class="wm:text-base wm:font-semibold">{{ t.history }}</h3>
        <UButton
          type="button"
          variant="outline"
          :label="t.reload"
          :loading="history.pending.value"
          @click="refreshHistory"
        />
      </div>
      <ErrorNotice v-if="history.message.value" :message="history.message.value" />
      <p v-if="attempts?.length === 0" class="wm:text-sm wm:text-muted">{{ t.empty }}</p>
      <ul v-else class="wm:flex wm:flex-col wm:gap-2">
        <li v-for="attempt in attempts" :key="attempt.id">
          <GoogleResult
            :attempt="attempt"
            :community="community(attempt.community)"
            @updated="refreshHistory"
          />
        </li>
      </ul>
    </section>
  </section>
</template>

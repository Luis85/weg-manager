<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef, useTemplateRef, watch } from "vue";
import type { Matter } from "../../../application/matters";
import type { UserMessage } from "../../../application/shell";
import {
  handoverList,
  handoverListChanges,
  readLatestHandover,
  type ScopedHandover,
} from "../../../application/week";
import { ErrorNotice, WeekHint, useAppEvents, useMessages, useQuery, useStream } from "../../shell";
import HandoverCard from "./HandoverCard.vue";

const props = defineProps<{
  current: ScopedHandover | undefined;
  scope: string | undefined;
  loading: boolean;
  unavailable?: boolean;
  message?: UserMessage | undefined;
  emptyId?: string;
  showHint?: boolean;
  matters: readonly Matter[];
  communityName: (id: string) => string;
}>();
const t = useMessages().week.handover;
const heading = useTemplateRef<HTMLElement>("heading");
const list = useStream(handoverList, handoverListChanges);
const overall = shallowRef(false);
const read = useQuery(readLatestHandover);
watch(
  () => props.scope,
  () => {
    overall.value = false;
  },
  { flush: "sync" },
);
const refreshOverall = () => {
  if (overall.value && list.value.ready && list.value.failure === undefined) void read.run();
};
watch([overall, list], refreshOverall, { flush: "sync" });
useAppEvents((event) => {
  if (event._tag === "FileModified" && list.value.records.some(({ path }) => path === event.path))
    refreshOverall();
});
const entry = computed(() => (overall.value ? read.value.value : props.current));
const loading = computed(() =>
  overall.value ? !list.value.ready || read.pending.value : props.loading,
);
const message = computed(() => (overall.value ? read.message.value : props.message));
const unavailable = computed(() =>
  overall.value ? list.value.failure !== undefined : props.unavailable === true,
);
const warning = computed(() => entry.value?.incomplete === true || unavailable.value);
const buttonLabel = computed(() => (overall.value ? t.showScoped : t.showOverall));
const buttonId = computed(() => (overall.value ? "handover-show-scoped" : "handover-show-overall"));
const showAll = computed(() => overall.value || props.scope === undefined);
</script>

<template>
  <section class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.title">
    <div class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2">
      <h3 ref="heading" tabindex="-1" class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
      <div class="wm:flex wm:flex-wrap wm:gap-2">
        <UButton
          v-if="scope !== undefined"
          type="button"
          size="sm"
          color="neutral"
          variant="outline"
          :label="buttonLabel"
          :data-testid="buttonId"
          @click="overall = !overall"
        />
        <slot name="action" />
      </div>
    </div>
    <WeekHint v-if="showHint" step="handoff" :focus-after-dismiss="heading" />
    <p class="wm:text-xs wm:text-muted">{{ showAll ? t.overall : t.scoped }}</p>
    <ErrorNotice v-if="message" :message="message" />
    <p v-else-if="loading" role="status" class="wm:text-sm wm:text-muted">{{ t.loading }}</p>
    <template v-else>
      <HandoverCard
        v-if="entry"
        :entry="entry"
        :overall="showAll"
        :matters="matters"
        :community-name="communityName"
      />
      <p v-if="warning" class="wm:text-sm wm:text-warning" data-testid="handover-unavailable">
        {{ entry ? t.incomplete : t.unavailable }}
      </p>
      <div v-else-if="!entry" class="wm:flex wm:flex-col wm:gap-2">
        <p class="wm:text-sm wm:text-muted" :data-testid="emptyId">{{ t.none }}</p>
        <slot name="empty-action" />
      </div>
    </template>
  </section>
</template>

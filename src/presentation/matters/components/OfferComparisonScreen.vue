<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import {
  offerComparisonChanges,
  offerComparisonRevision,
  readOfferComparison,
  type OfferComparison,
  type OfferComparisonRow,
} from "../../../application/matters";
import { ErrorNotice, useAppEvents, useMessages, useQuery, useRoute, useStream } from "../../shell";
import OfferComparisonList from "./OfferComparisonList.vue";
import OfferForm from "./OfferForm.vue";
import OfferPreferenceForm from "./OfferPreferenceForm.vue";

type Editing =
  | {
      readonly kind: "offer";
      readonly comparison: OfferComparison;
      readonly predecessor?: OfferComparisonRow;
    }
  | {
      readonly kind: "preference";
      readonly comparison: OfferComparison;
      readonly offer: OfferComparisonRow;
    };

const t = useMessages().matters.offers;
const route = useRoute();
const heading = useTemplateRef<HTMLHeadingElement>("heading");
const comparison = shallowRef<OfferComparison>();
const editing = shallowRef<Editing>();
const query = useQuery(readOfferComparison);
const revision = useStream(offerComparisonRevision, offerComparisonChanges);
let trigger: HTMLElement | undefined;

const load = async () => {
  if (route.value.name !== "offer-comparison") return;
  const outcome = await query.run(route.value.matterId);
  if (outcome._tag === "success") comparison.value = outcome.value;
  if (outcome._tag === "failure") comparison.value = undefined;
};
watch(revision, () => void load(), { immediate: true });
onMounted(() => heading.value?.focus());
useAppEvents((event) => {
  if (event._tag !== "FileModified") return;
  const current = comparison.value;
  if (
    current?.offers.some(({ path }) => path === event.path) === true ||
    current?.sources.some(({ path }) => path === event.path) === true
  )
    void load();
});

const hasChoices = computed(() => {
  const current = comparison.value;
  return current !== undefined && current.suppliers.length > 0 && current.sources.length > 0;
});
const actionsBlocked = computed(() => editing.value !== undefined);
const addDisabled = computed(() =>
  actionsBlocked.value || !hasChoices.value ? "true" : undefined,
);
const missingChoices = computed(() => comparison.value !== undefined && !hasChoices.value);
const preferenceEditor = computed(() =>
  editing.value?.kind === "preference" ? editing.value : undefined,
);
const offerEditor = computed(() => (editing.value?.kind === "offer" ? editing.value : undefined));
const showEditor = (next: Editing, event: MouseEvent) => {
  if (actionsBlocked.value) return;
  trigger = (event.currentTarget as HTMLElement | null) ?? undefined;
  editing.value = next;
};
const add = (event: MouseEvent) => {
  const current = comparison.value;
  if (current !== undefined && hasChoices.value)
    showEditor({ kind: "offer", comparison: current }, event);
};
const revise = (predecessor: OfferComparisonRow, event: MouseEvent) => {
  const current = comparison.value;
  if (current !== undefined) showEditor({ kind: "offer", comparison: current, predecessor }, event);
};
const prefer = (offer: OfferComparisonRow, event: MouseEvent) => {
  const current = comparison.value;
  if (current !== undefined) showEditor({ kind: "preference", comparison: current, offer }, event);
};
const close = () => {
  const target = trigger;
  trigger = undefined;
  editing.value = undefined;
  void nextTick(() => (target?.isConnected ? target : heading.value)?.focus());
};
const saved = () => {
  close();
  void load();
};
</script>

<template>
  <section class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4" data-testid="offer-comparison-screen">
    <header class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2">
      <div>
        <h2 ref="heading" tabindex="-1" class="wm:text-lg wm:font-semibold">{{ t.title }}</h2>
        <p v-if="comparison" class="wm:text-sm wm:wrap-anywhere">{{ comparison.matterLabel }}</p>
      </div>
      <UButton
        v-if="comparison"
        type="button"
        :label="t.add"
        :aria-disabled="addDisabled"
        data-testid="offer-add"
        @click="add"
      />
    </header>
    <p v-if="missingChoices" role="status" class="wm:text-sm wm:text-muted">
      {{ t.missingChoices }}
    </p>
    <p v-if="query.pending.value" role="status" class="wm:text-sm wm:text-muted">{{ t.loading }}</p>
    <div v-if="query.message.value" class="wm:flex wm:flex-col wm:items-start wm:gap-2">
      <ErrorNotice :message="query.message.value" />
      <UButton type="button" variant="outline" :label="t.reload" @click="load" />
    </div>
    <OfferPreferenceForm
      v-if="preferenceEditor"
      :comparison="preferenceEditor.comparison"
      :offer="preferenceEditor.offer"
      @done="saved"
      @cancel="close"
    />
    <OfferForm
      v-else-if="offerEditor"
      :comparison="offerEditor.comparison"
      :predecessor="offerEditor.predecessor"
      @done="saved"
      @cancel="close"
    />
    <OfferComparisonList
      v-if="comparison"
      :comparison="comparison"
      :editing="actionsBlocked"
      @revise="revise"
      @prefer="prefer"
    />
  </section>
</template>

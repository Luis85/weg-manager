<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, shallowRef, useTemplateRef } from "vue";
import type { ClassifiedSourceItem, Source } from "../../../application/matters";
import { useMessages } from "../../shell";
import SourceClassificationEvidence from "./SourceClassificationEvidence.vue";
import SourceClassificationForm from "./SourceClassificationForm.vue";
import SourceClassificationHistory from "./SourceClassificationHistory.vue";
import SourceClassificationShare from "./SourceClassificationShare.vue";

const props = defineProps<{
  source: Source;
  item: ClassifiedSourceItem;
  body: string;
  refreshing: boolean;
}>();
const t = useMessages().matters.sources.classification;
const root = useTemplateRef<HTMLElement>("root");
type Mode = "classification" | "share";
const editing = shallowRef<{
  mode: Mode;
  source: Source;
  item: ClassifiedSourceItem;
  body: string;
}>();
const notice = shallowRef("");
let trigger: HTMLElement | undefined;
const start = (mode: Mode, event: MouseEvent) => {
  trigger = event.currentTarget as HTMLElement;
  notice.value = "";
  editing.value = { mode, source: props.source, item: props.item, body: props.body };
  const selector =
    mode === "classification"
      ? "[data-testid=source-classification-kind]"
      : "[data-testid=source-classification-preview]";
  void nextTick(() => root.value?.querySelector<HTMLElement>(selector)?.focus());
};
const close = () => {
  editing.value = undefined;
  const target = trigger?.isConnected === true ? trigger : root.value;
  void nextTick(() => target?.focus());
};
const saved = (mode: Mode) => {
  notice.value = mode === "classification" ? t.classificationSaved : t.reviewSaved;
  if (mode === "share") trigger = undefined;
  close();
};
const path = computed(() =>
  props.item.target.kind === "original" ? props.item.target.path : undefined,
);
const targetLabel = computed(() => (props.item.target.kind === "text" ? t.text : t.original));
const classification = computed(() =>
  props.item.classification === undefined
    ? t.statuses.unclassified
    : t.types[props.item.classification],
);
const state = computed(() => {
  if (props.refreshing) return t.checking;
  if (props.item.classification === "private" || props.item.classification === "assessment")
    return t.blocked;
  if (props.item.state === "unclassified") return t.statuses.unreviewed;
  return t.statuses[props.item.state];
});
const canChange = computed(
  () =>
    props.source.editable &&
    props.item.fingerprint !== undefined &&
    props.item.state !== "unavailable",
);
const canConfirm = computed(
  () =>
    canChange.value &&
    props.item.classification === "information" &&
    props.item.state !== "reviewed",
);
const editLabel = computed(() => (props.item.classification === undefined ? t.open : t.correct));
</script>

<template>
  <div
    ref="root"
    tabindex="-1"
    role="group"
    :aria-label="targetLabel"
    class="wm:flex wm:flex-col wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-2"
    data-testid="source-classification-target"
    :data-classification-target="item.target.kind"
    :data-original-path="path"
  >
    <div class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2">
      <div>
        <p class="wm:text-sm wm:font-medium" data-testid="source-classification-state">
          {{ classification }}
        </p>
        <p class="wm:text-xs wm:text-muted" data-testid="source-sharing-state">{{ state }}</p>
      </div>
      <div class="wm:flex wm:flex-wrap wm:gap-2">
        <UButton
          v-if="canChange"
          type="button"
          size="xs"
          color="neutral"
          variant="outline"
          :label="editLabel"
          :disabled="editing !== undefined || refreshing"
          data-testid="source-classification-open"
          @click="start('classification', $event)"
        />
        <UButton
          v-if="canConfirm"
          type="button"
          size="xs"
          color="neutral"
          variant="outline"
          :label="t.share"
          :disabled="editing !== undefined || refreshing"
          data-testid="source-sharing-review"
          @click="start('share', $event)"
        />
      </div>
    </div>
    <template v-if="editing?.mode === 'classification'">
      <SourceClassificationEvidence
        :source="editing.source"
        :item="editing.item"
        :body="editing.body"
      />
      <SourceClassificationForm
        :source="editing.source"
        :item="editing.item"
        @saved="saved('classification')"
        @cancel="close"
      />
    </template>
    <SourceClassificationShare
      v-else-if="editing"
      :source="editing.source"
      :item="editing.item"
      :body="editing.body"
      @saved="saved('share')"
      @cancel="close"
    />
    <SourceClassificationHistory :entries="item.history" />
    <p v-if="notice" role="status" class="wm:text-sm">{{ notice }}</p>
  </div>
</template>

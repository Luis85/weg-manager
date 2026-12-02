<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef, useTemplateRef } from "vue";
import {
  productFeedbackList,
  productFeedbackListChanges,
  type ProductFeedback,
} from "../../../application/feedback";
import { productFeedbackType } from "../../../domain/feedback";
import { cardKey, RecordSheet, useRecordScreen } from "../../notes";
import { ErrorNotice, useMessages, useStream } from "../../shell";
import FeedbackDetail from "./FeedbackDetail.vue";
import FeedbackForm from "./FeedbackForm.vue";

const t = useMessages().feedback;
const root = useTemplateRef<HTMLElement>("root");
const list = useStream(productFeedbackList, productFeedbackListChanges);
const selected = shallowRef<string>();
const screen = useRecordScreen({
  type: productFeedbackType,
  list: () => list.value,
  root: () => root.value ?? undefined,
});
const { failure, loadingShown, empty, editing } = screen;
const record = computed(() => list.value.records.find((row) => cardKey(row) === selected.value));
const title = computed(() => (editing.value?.record === undefined ? t.add : t.edit));
const labelFor = ({ values, fileName }: ProductFeedback) => {
  const flow = values.flow ?? fileName;
  const observation = Array.from(values.observation?.replace(/\s+/gu, " ").trim() ?? "");
  if (observation.length === 0) return flow;
  const excerpt = observation.slice(0, 72).join("");
  return `${flow} · ${excerpt}${observation.length > 72 ? "…" : ""}`;
};
const choices = computed(() =>
  list.value.records.map((row) => {
    const key = cardKey(row);
    const active = selected.value === key;
    return {
      key,
      label: labelFor(row),
      active,
      variant: active ? "soft" : "outline",
    } as const;
  }),
);
const edit = () => {
  if (record.value !== undefined) screen.edit(record.value);
};
</script>

<template>
  <section
    ref="root"
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4"
    data-testid="product-feedback-screen"
  >
    <div class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2">
      <h2 class="wm:text-lg wm:font-semibold">{{ t.title }}</h2>
      <UButton
        type="button"
        :label="t.add"
        data-testid="feedback-add"
        data-focus="add"
        @click="screen.create"
      />
    </div>
    <ErrorNotice v-if="failure" :message="failure" :handlers="{ retry: screen.retry }" />
    <p v-if="loadingShown" class="wm:text-sm wm:text-muted" role="status">{{ t.loading }}</p>
    <p v-if="empty" class="wm:text-sm wm:text-muted">{{ t.empty }}</p>
    <ul class="wm:flex wm:flex-wrap wm:gap-2" :aria-label="t.title">
      <li
        v-for="choice in choices"
        :key="choice.key"
        class="wm:min-w-0 wm:max-w-full"
        :data-card-key="choice.key"
      >
        <UButton
          type="button"
          color="neutral"
          class="wm:max-w-full wm:whitespace-normal wm:wrap-anywhere wm:text-start"
          :variant="choice.variant"
          :label="choice.label"
          :aria-pressed="choice.active"
          data-testid="feedback-select"
          data-focus="edit"
          @click="selected = choice.key"
        />
      </li>
    </ul>
    <FeedbackDetail v-if="record" :key="cardKey(record)" :record="record" @edit="edit" />
    <RecordSheet :title="title" :state="screen">
      <template #body>
        <FeedbackForm
          v-if="editing"
          :record="editing.record"
          @saved="screen.saved"
          @cancel="screen.close"
        />
      </template>
    </RecordSheet>
  </section>
</template>

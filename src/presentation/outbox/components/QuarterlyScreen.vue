<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { nextTick, shallowRef, useTemplateRef, watch } from "vue";
import type { AppError } from "../../../application/errors";
import {
  previewQuarterlyReport,
  readQuarterlyFacts,
  saveQuarterlyReport,
  type QuarterlyFact,
  type QuarterlyReportPreview,
} from "../../../application/outbox";
import { today, todayChanges, type UserMessage } from "../../../application/shell";
import { validQuarterlyContent, validQuarterlyPeriod } from "../../../domain/outbox";
import { ErrorNotice, useCommand, useMessages, useQuery, useStream } from "../../shell";
import { useReportCommunityOptions } from "../use-report-community-options";
import QuarterlyEditor from "./QuarterlyEditor.vue";
import QuarterlyReview from "./QuarterlyReview.vue";
import QuarterlyScopeFields from "./QuarterlyScopeFields.vue";

const t = useMessages().outbox.quarterly;
const { options: communityOptions } = useReportCommunityOptions(t.chooseCommunity);

const date = useStream(today, todayChanges).value;
const defaults = {
  communityId: "",
  year: date.slice(0, 4),
  quarter: String(Math.ceil(Number(date.slice(5, 7)) / 3)),
  factIds: [] as string[],
  german: "",
  english: "",
  germanReviewed: false,
  englishReviewed: false,
};
const factsQuery = useQuery(readQuarterlyFacts);
const previewQuery = useQuery(previewQuarterlyReport);
const saveCommand = useCommand(saveQuarterlyReport);
const facts = shallowRef<readonly QuarterlyFact[]>();
const preview = shallowRef<QuarterlyReportPreview>();
const savedPath = shallowRef<string>();
const message = shallowRef<UserMessage>();
const needsReload = shallowRef(false);
const invalid = shallowRef(false);
const root = useTemplateRef<HTMLFormElement>("root");
const review = useTemplateRef<HTMLElement>("review");
let factsRevision = 0;
let previewRevision = 0;

const form = useForm({
  defaultValues: defaults,
  validators: {
    onSubmit: ({ value }) => (validQuarterlyContent(value) ? undefined : t.selectionRequired),
  },
  onSubmitInvalid: () => {
    invalid.value = true;
    void nextTick(() =>
      root.value?.querySelector<HTMLElement>("[data-testid=quarterly-selection-error]")?.focus(),
    );
  },
  onSubmit: async ({ value: { communityId, year, quarter, factIds, german, english } }) => {
    clearPreview();
    const revision = previewRevision;
    const result = await previewQuery.run({
      communityId,
      year: Number(year),
      quarter: Number(quarter),
      factIds,
      german,
      english,
    });
    if (revision !== previewRevision) return;
    if (result._tag === "failure") {
      message.value = describeFailure(result.error, result.message);
      needsReload.value = true;
    }
    if (result._tag !== "success") return;
    preview.value = result.value;
    await nextTick();
    review.value?.focus();
  },
});
const value = form.useSelector((state) => state.values);

function describeFailure(error: AppError, generic: UserMessage): UserMessage {
  if (error._tag !== "InvalidOutputError" || error.reason === "attachment") return generic;
  return { ...generic, ...t.errors[error.reason] };
}

function clearPreview() {
  previewRevision += 1;
  preview.value = undefined;
  savedPath.value = undefined;
  message.value = undefined;
  invalid.value = false;
  form.setFieldValue("germanReviewed", false);
  form.setFieldValue("englishReviewed", false);
}

const loadFacts = async () => {
  clearPreview();
  facts.value = undefined;
  needsReload.value = false;
  form.setFieldValue("factIds", []);
  const revision = ++factsRevision;
  const { communityId, year, quarter } = form.state.values;
  if (communityId === "" || !validQuarterlyPeriod(Number(year), Number(quarter))) return;
  const result = await factsQuery.run(communityId, Number(year), Number(quarter));
  if (revision !== factsRevision) return;
  if (result._tag === "failure") {
    message.value = describeFailure(result.error, result.message);
    needsReload.value = true;
  }
  if (result._tag === "success") facts.value = result.value.facts;
};

const changeScope = (key: "communityId" | "year" | "quarter", next: string) => {
  if (form.state.values[key] === next) return;
  form.setFieldValue(key, next);
  form.setFieldValue("german", "");
  form.setFieldValue("english", "");
  void loadFacts();
};

watch(communityOptions, (options) => {
  const selected = form.state.values.communityId;
  if (!options.some((entry) => entry.value === selected)) changeScope("communityId", "");
});

const changeText = (key: "german" | "english", text: string) => {
  form.setFieldValue(key, text);
  clearPreview();
};
const select = (ids: string[]) => {
  form.setFieldValue("factIds", ids);
  clearPreview();
};
const submit = () => {
  if (!saveCommand.pending.value && !previewQuery.pending.value) void form.handleSubmit();
};

const saveFailed = (error: AppError, generic: UserMessage) => {
  if (error._tag === "InvalidOutputError" && error.reason !== "attachment") {
    clearPreview();
    needsReload.value = error.reason !== "unreviewed";
  }
  message.value = describeFailure(error, generic);
};

const save = async () => {
  const current = preview.value;
  const { germanReviewed: de, englishReviewed: en } = form.state.values;
  if (current === undefined || !de || !en || saveCommand.pending.value) return;
  const revision = previewRevision;
  const result = await saveCommand.run(current, { de, en, basisHash: current.basisHash });
  if (revision !== previewRevision) return;
  if (result._tag === "failure") saveFailed(result.error, result.message);
  if (result._tag === "success") {
    message.value = undefined;
    savedPath.value = result.value.path;
  }
};
</script>

<template>
  <section class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4" data-testid="quarterly-screen">
    <h2 class="wm:text-lg wm:font-semibold">{{ t.title }}</h2>
    <form ref="root" novalidate @submit.prevent="submit">
      <fieldset
        :disabled="saveCommand.pending.value"
        class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4"
      >
        <QuarterlyScopeFields
          :community-id="value.communityId"
          :year="value.year"
          :quarter="value.quarter"
          :communities="communityOptions"
          @change="changeScope"
        />
        <p v-if="factsQuery.pending.value" class="wm:text-sm wm:text-muted" role="status">
          {{ t.loading }}
        </p>
        <QuarterlyEditor
          v-if="facts"
          :facts="facts"
          :selection="value.factIds"
          :german="value.german"
          :english="value.english"
          :pending="previewQuery.pending.value"
          :invalid="invalid"
          @select="select"
          @edit="changeText"
        />
      </fieldset>
    </form>
    <ErrorNotice v-if="message" :message="message" />
    <UButton
      v-if="needsReload"
      type="button"
      color="neutral"
      variant="outline"
      class="wm:self-start"
      :label="t.reload"
      data-testid="quarterly-reload"
      @click="loadFacts"
    />
    <div v-if="preview" ref="review" tabindex="-1">
      <QuarterlyReview
        :text="preview.text"
        :german-reviewed="value.germanReviewed"
        :english-reviewed="value.englishReviewed"
        :pending="saveCommand.pending.value"
        :saved-path="savedPath"
        @review="(language, approved) => form.setFieldValue(language, approved)"
        @save="save"
      />
    </div>
  </section>
</template>

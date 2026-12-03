<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import {
  calendarDatesChanges,
  calendarDatesRevision,
  previewCalendarEvent,
  readCalendarDates,
  saveCalendarEvent,
  type CalendarDate,
  type CalendarPreview,
} from "../../../application/calendar";
import type { UserMessage } from "../../../application/shell";
import { validCalendarTitleAddition } from "../../../domain/calendar";
import { ChoiceField, TextField } from "../../notes";
import { ErrorNotice, useCommand, useMessages, useQuery, useStream } from "../../shell";
import CalendarReview from "./CalendarReview.vue";

const props = defineProps<{ recordId: string }>();
const t = useMessages().calendar;
const heading = useTemplateRef<HTMLHeadingElement>("heading");
const root = useTemplateRef<HTMLFormElement>("root");
const review = useTemplateRef<{ focus(): void; containsFocus(): boolean }>("review");
const dates = useQuery(readCalendarDates);
const preview = useQuery(previewCalendarEvent);
const write = useCommand(saveCalendarEvent);
const choices = shallowRef<readonly CalendarDate[]>();
const shown = shallowRef<CalendarPreview>();
const problem = shallowRef<UserMessage>();
const saved = shallowRef<string>();
const revision = useStream(calendarDatesRevision, calendarDatesChanges);
const busy = computed(() => dates.pending.value || preview.pending.value || write.pending.value);
const hasDates = computed(() => Boolean(choices.value?.length));
const hasNoDate = computed(() => choices.value?.length === 0);
const message = computed(() => dates.message.value ?? problem.value);
const options = computed(() => [
  { value: "", label: t.choose },
  ...(choices.value ?? []).map(({ kind, day }) => ({
    value: kind,
    label: `${t.dateKinds[kind]} · ${day}`,
  })),
]);
const findDate = (kind: string) => choices.value?.find((choice) => choice.kind === kind);
const fieldError = (errors: readonly (string | undefined)[]) => errors[0] ?? false;
const detachReview = () => {
  const returnFocus = review.value?.containsFocus();
  shown.value = undefined;
  if (returnFocus) {
    void nextTick(() =>
      (
        root.value?.querySelector<HTMLElement>("[data-testid=calendar-date]") ?? heading.value
      )?.focus(),
    );
  }
};
const clearOutput = () => {
  detachReview();
  saved.value = undefined;
  problem.value = undefined;
};

const form = useForm({
  defaultValues: { kind: "", title: "" },
  onSubmitInvalid: () => {
    void nextTick(() => root.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  },
  onSubmit: async ({ value }) => {
    const date = findDate(value.kind);
    if (date === undefined) return;
    clearOutput();
    const result = await preview.run(props.recordId, date.kind, value.title);
    if (result._tag === "failure") problem.value = result.message;
    if (result._tag !== "success") return;
    if (findDate(value.kind)?.day !== result.value.day) {
      showChanged();
      return;
    }
    shown.value = result.value;
    await nextTick();
    review.value?.focus();
  },
});
const kindValidator = {
  onSubmit: ({ value }: { value: string }) => (findDate(value) ? undefined : t.requiredDate),
};
const titleValidator = {
  onSubmit: ({ value }: { value: string }) =>
    validCalendarTitleAddition(value) ? undefined : t.errors.title.detail,
};
function applyDates(next: readonly CalendarDate[]) {
  choices.value = next;
  const { kind } = form.state.values;
  if (!findDate(kind)) form.setFieldValue("kind", next.length === 1 ? (next[0]?.kind ?? "") : "");
  const current = shown.value;
  if (current && findDate(current.kind)?.day !== current.day) {
    clearOutput();
    problem.value = { ...t.errors.stale, severity: "warning" };
  }
}
async function loadDates() {
  const result = await dates.run(props.recordId);
  if (result._tag === "success") applyDates(result.value);
  if (result._tag !== "failure") return;
  choices.value = undefined;
  clearOutput();
}
function showChanged() {
  problem.value = { ...t.errors.stale, severity: "warning" };
  void loadDates();
}
const submit = () => {
  if (!busy.value) void form.handleSubmit();
};
const save = async () => {
  const current = shown.value;
  if (current === undefined || busy.value) return;
  problem.value = undefined;
  saved.value = undefined;
  const result = await write.run(current);
  if (result._tag === "success") saved.value = result.value.path;
  if (result._tag !== "failure") return;
  problem.value = result.message;
  if (result.error._tag === "InvalidCalendarExportError") {
    detachReview();
    void loadDates();
  }
};

watch(revision, () => void loadDates(), { immediate: true });
onMounted(() => heading.value?.focus());
</script>

<template>
  <section class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4" data-testid="calendar-export-screen">
    <h2 ref="heading" tabindex="-1" class="wm:text-lg wm:font-semibold">{{ t.title }}</h2>
    <p v-if="dates.pending.value" role="status" class="wm:text-sm wm:text-muted">{{ t.loading }}</p>
    <ErrorNotice v-if="message" :message="message" />
    <UButton
      v-if="dates.message.value"
      type="button"
      class="wm:self-start"
      variant="outline"
      :label="t.reload"
      @click="loadDates"
    />
    <p v-if="hasNoDate" class="wm:text-sm" data-testid="calendar-empty">
      {{ t.empty }}
    </p>
    <form
      v-if="hasDates"
      ref="root"
      novalidate
      class="wm:flex wm:flex-col wm:items-start wm:gap-3"
      @submit.prevent="submit"
    >
      <form.Field name="kind" :validators="kindValidator">
        <template #default="{ field }">
          <ChoiceField
            :label="t.date"
            :value="field.state.value"
            :options="options"
            :error="fieldError(field.state.meta.errors)"
            :blocked="busy"
            required
            test-id="calendar-date"
            @change="
              (value) => {
                field.handleChange(value);
                clearOutput();
              }
            "
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
      <form.Field name="title" :validators="titleValidator">
        <template #default="{ field }">
          <TextField
            :label="t.addition"
            :value="field.state.value"
            :error="fieldError(field.state.meta.errors)"
            :read-only="busy"
            test-id="calendar-title"
            @change="
              (value) => {
                field.handleChange(value);
                clearOutput();
              }
            "
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
      <UButton
        type="submit"
        variant="outline"
        :aria-disabled="busy"
        :label="t.prepare"
        data-testid="calendar-prepare"
      />
    </form>
    <CalendarReview v-if="shown" ref="review" :event="shown" :blocked="busy" @save="save" />
    <p v-if="saved" role="status" class="wm:text-sm wm:wrap-anywhere" data-testid="calendar-saved">
      {{ t.saved(saved) }}
    </p>
  </section>
</template>

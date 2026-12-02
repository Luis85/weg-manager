<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, useTemplateRef } from "vue";
import type {
  AnalysisCandidates,
  AnalysisChoice,
  AnalysisEvent,
} from "../../../application/overview";
import { validAnalysisPeriod } from "../../../domain/overview";
import { ChoiceField } from "../../notes";
import { useMessages } from "../../shell";

const props = defineProps<{ candidates: AnalysisCandidates; pending: boolean }>();
const emit = defineEmits<{ apply: [choice: AnalysisChoice] }>();
const t = useMessages().overview.analysis;
const formElement = useTemplateRef<HTMLFormElement>("pairForm");
type Endpoint = "start" | "end";
const initial: Record<Endpoint, AnalysisEvent | undefined> = { start: undefined, end: undefined };
const validPair = ({ start, end }: typeof initial) =>
  start !== undefined &&
  end !== undefined &&
  start.id !== end.id &&
  validAnalysisPeriod(start.occurredOn ?? "", end.occurredOn ?? "");
const form = useForm({
  defaultValues: initial,
  validators: {
    onSubmit: ({ value }) => (validPair(value) ? undefined : t.invalidPair),
  },
  onSubmitInvalid: () => {
    void nextTick(() =>
      formElement.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(),
    );
  },
  onSubmit: ({ value: { start, end } }) => {
    const { matterId, metric } = props.candidates;
    if (start !== undefined && end !== undefined) emit("apply", { matterId, metric, start, end });
  },
});
const value = form.useSelector((state) => state.values);
const selected = computed(() => ({
  start: value.value.start?.id ?? "",
  end: value.value.end?.id ?? "",
}));
const issues = form.useSelector((state) => state.errorMap);
const options = (events: readonly AnalysisEvent[]) => [
  { value: "", label: t.chooseEvent },
  ...events.map((event) => ({
    value: event.id,
    label: `${event.occurredOn ?? t.unknownDate} · ${event.text} · ${event.source?.label ?? t.missingSource}`,
  })),
];
const startOptions = computed(() => options(props.candidates.starts));
const endOptions = computed(() => options(props.candidates.ends));
const choose = (key: Endpoint, id: string) => {
  const events = key === "start" ? props.candidates.starts : props.candidates.ends;
  form.setFieldValue(
    key,
    events.find((event) => event.id === id),
  );
  form.setErrorMap({});
};
const submit = () => {
  if (!props.pending) void form.handleSubmit();
};
</script>

<template>
  <form
    ref="pairForm"
    data-testid="period-analysis-pairing"
    :data-analysis-key="`${candidates.matterId}-${candidates.metric}`"
    novalidate
    @submit.prevent="submit"
  >
    <fieldset class="wm:flex wm:min-w-0 wm:flex-col wm:items-start wm:gap-2 wm:p-2">
      <legend class="wm:text-sm wm:font-semibold wm:wrap-break-word">
        {{ candidates.matterLabel }}
      </legend>
      <ChoiceField
        :label="t.start"
        :value="selected.start"
        :options="startOptions"
        :error="false"
        test-id="period-analysis-pair-start"
        required
        @change="choose('start', $event)"
      />
      <ChoiceField
        :label="t.end"
        :value="selected.end"
        :options="endOptions"
        :error="issues.onSubmit ?? false"
        test-id="period-analysis-pair-end"
        required
        @change="choose('end', $event)"
      />
      <UButton
        type="submit"
        color="neutral"
        variant="outline"
        size="sm"
        data-testid="period-analysis-apply-pair"
        :aria-disabled="pending ? 'true' : undefined"
        :label="t.applyPair"
      />
    </fieldset>
  </form>
</template>

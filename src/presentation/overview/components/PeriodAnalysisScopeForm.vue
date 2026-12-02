<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { nextTick, useTemplateRef, watch } from "vue";
import { validAnalysisPeriod } from "../../../domain/overview";
import { ChoiceField, TextField } from "../../notes";
import { useMessages } from "../../shell";

type Scope = { communityId: string; start: string; end: string };
const props = defineProps<{
  day: string;
  pending: boolean;
  communities: readonly { readonly value: string; readonly label: string }[];
}>();
const emit = defineEmits<{ analyze: [scope: Scope]; change: [] }>();
const t = useMessages().overview.analysis;
const formElement = useTemplateRef<HTMLFormElement>("scopeForm");
const form = useForm({
  defaultValues: {
    communityId: "",
    start: `${props.day.slice(0, 7)}-01`,
    end: props.day,
  },
  onSubmitInvalid: () => {
    void nextTick(() =>
      formElement.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(),
    );
  },
  onSubmit: ({ value }) => emit("analyze", value),
});
const value = form.useSelector((state) => state.values);
watch(value, () => emit("change"));

const invalidCommunity = ({ value: id }: { value: string }) =>
  id !== "" && props.communities.some((entry) => entry.value === id)
    ? undefined
    : t.chooseCommunity;
const invalidStart = ({ value: date }: { value: string }) =>
  validAnalysisPeriod(date, props.day) ? undefined : t.invalidStart;
const invalidEnd = ({ value: date }: { value: string }) =>
  validAnalysisPeriod(form.state.values.start, date) && date <= props.day
    ? undefined
    : t.invalidEnd;
const dates = [
  { name: "start", label: t.from, onSubmit: invalidStart, id: "period-analysis-start" },
  { name: "end", label: t.to, onSubmit: invalidEnd, id: "period-analysis-end" },
] as const;
const submit = () => {
  if (!props.pending) void form.handleSubmit();
};
</script>

<template>
  <form
    ref="scopeForm"
    novalidate
    class="wm:grid wm:items-start wm:gap-3 wm:sm:grid-cols-2"
    @submit.prevent="submit"
  >
    <div class="wm:sm:col-span-2">
      <form.Field name="communityId" :validators="{ onSubmit: invalidCommunity }">
        <template #default="{ field }">
          <ChoiceField
            :label="t.community"
            :value="field.state.value"
            :options="communities"
            :error="field.state.meta.errors[0] ?? false"
            test-id="period-analysis-community"
            required
            @change="field.handleChange"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
    </div>
    <form.Field
      v-for="date in dates"
      :key="date.name"
      :name="date.name"
      :validators="{ onSubmit: date.onSubmit }"
    >
      <template #default="{ field }">
        <TextField
          :label="date.label"
          :value="field.state.value"
          :error="field.state.meta.errors[0] ?? false"
          :test-id="date.id"
          type="date"
          required
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <div>
      <UButton
        type="submit"
        color="neutral"
        variant="outline"
        size="sm"
        data-testid="period-analysis-run"
        :label="t.run"
        :aria-disabled="pending ? 'true' : undefined"
      />
    </div>
  </form>
</template>

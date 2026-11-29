<script setup lang="ts">
import UFormField from "@nuxt/ui/components/FormField.vue";
import UTextarea from "@nuxt/ui/components/Textarea.vue";
import type { DecisionCardInput } from "../../../domain/week";
import { ChoiceField } from "../../notes";
import { useMessages } from "../../shell";
import type { DecisionForm } from "../decision-form";

type StringField = {
  [Key in keyof DecisionCardInput]: DecisionCardInput[Key] extends string ? Key : never;
}[keyof DecisionCardInput];

const props = defineProps<{
  state: DecisionForm;
  name: StringField;
  choices?: readonly { readonly value: string; readonly label: string }[];
  locked?: boolean;
}>();
const { form, validators, errorOf } = props.state;
const { fields } = useMessages().week.decisionCard.record;
const t = useMessages().week.decisionAction;
</script>

<template>
  <form.Field :name="name" :validators="validators(name)">
    <template #default="{ field }">
      <ChoiceField
        v-if="choices"
        :label="fields[name]"
        :value="field.state.value"
        :options="choices"
        :error="errorOf(name, field.state.meta)"
        :test-id="`decision-card-${name}`"
        @change="field.handleChange"
        @blur="field.handleBlur"
      />
      <UFormField
        v-else
        :label="fields[name]"
        :error="errorOf(name, field.state.meta)"
        :help="locked ? t.editLocked : ''"
      >
        <UTextarea
          :model-value="field.state.value"
          :rows="3"
          :readonly="locked"
          class="wm:w-full"
          :data-testid="`decision-card-${name}`"
          @update:model-value="(next: string) => field.handleChange(next)"
          @blur="field.handleBlur"
        />
      </UFormField>
    </template>
  </form.Field>
</template>

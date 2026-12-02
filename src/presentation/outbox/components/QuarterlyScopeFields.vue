<script setup lang="ts">
import UFormField from "@nuxt/ui/components/FormField.vue";
import UInput from "@nuxt/ui/components/Input.vue";
import { validQuarterlyPeriod } from "../../../domain/outbox";
import { ChoiceField } from "../../notes";
import { useMessages } from "../../shell";

defineProps<{
  communityId: string;
  year: string;
  quarter: string;
  communities: readonly { readonly value: string; readonly label: string }[];
}>();
const emit = defineEmits<{ change: [key: "communityId" | "year" | "quarter", value: string] }>();
const t = useMessages().outbox.quarterly;
const quarters = t.quarters.map((label, index) => ({ value: String(index + 1), label }));
</script>

<template>
  <div class="wm:grid wm:gap-3 wm:sm:grid-cols-2">
    <div class="wm:sm:col-span-2">
      <ChoiceField
        :label="t.community"
        :value="communityId"
        :options="communities"
        :error="false"
        test-id="quarterly-community"
        required
        @change="emit('change', 'communityId', $event)"
      />
    </div>
    <UFormField :label="t.year" :error="!validQuarterlyPeriod(Number(year), 1) && t.invalidYear">
      <UInput
        type="number"
        :min="1"
        :max="9999"
        :model-value="year"
        class="wm:w-full"
        data-testid="quarterly-year"
        @update:model-value="emit('change', 'year', String($event))"
      />
    </UFormField>
    <ChoiceField
      :label="t.quarter"
      :value="quarter"
      :options="quarters"
      :error="false"
      test-id="quarterly-quarter"
      required
      @change="emit('change', 'quarter', $event)"
    />
  </div>
</template>

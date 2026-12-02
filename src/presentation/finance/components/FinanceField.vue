<script setup lang="ts">
import { computed } from "vue";
import { ChoiceField, TextField } from "../../notes";
import type { InputField } from "../form-fields";

const props = defineProps<{
  item: InputField;
  value: string | undefined;
  error: string | undefined;
  pending: boolean;
  required: boolean;
}>();
const emit = defineEmits<{ change: [value: string]; blur: [] }>();
const attributes = computed(() => ({
  label: props.item.label,
  testId: props.item.id,
  required: props.required,
  value: props.value ?? "",
  error: props.error ?? (false as const),
}));
</script>
<template>
  <ChoiceField
    v-if="item.options"
    v-bind="attributes"
    :options="item.options"
    :blocked="pending"
    @change="emit('change', $event)"
    @blur="emit('blur')"
  />
  <TextField
    v-else
    v-bind="attributes"
    :type="item.type ?? 'text'"
    :read-only="pending"
    :help="item.help"
    @change="emit('change', $event)"
    @blur="emit('blur')"
  />
</template>

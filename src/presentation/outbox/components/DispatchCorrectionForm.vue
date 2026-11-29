<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import UFormField from "@nuxt/ui/components/FormField.vue";
import UTextarea from "@nuxt/ui/components/Textarea.vue";
import { useForm } from "@tanstack/vue-form";
import { onScopeDispose, watchEffect } from "vue";
import { recordDispatchCorrection, type Dispatch } from "../../../application/outbox";
import { validDispatchCorrection } from "../../../domain/outbox";
import { ErrorNotice, useCommand, useMessages } from "../../shell";

const props = defineProps<{ receipt: Dispatch }>();
const emit = defineEmits<{ saved: []; cancel: []; dirty: [value: boolean] }>();
const catalog = useMessages().outbox;
const t = catalog.dispatch;
const command = useCommand(recordDispatchCorrection);
const form = useForm({
  defaultValues: { remark: "" },
  onSubmit: async ({ value }) => {
    const outcome = await command.run(props.receipt, value.remark);
    if (outcome._tag === "success") emit("saved");
  },
});
const dirty = form.useSelector((state) => state.isDirty);
watchEffect(() => emit("dirty", dirty.value));
onScopeDispose(() => emit("dirty", false));
const validate = ({ value }: { value: string }) =>
  validDispatchCorrection(value) ? undefined : t.issues["correction.required"];
const submit = () => {
  if (!command.pending.value) void form.handleSubmit();
};
</script>

<template>
  <form class="wm:flex wm:flex-col wm:gap-4 wm:p-4 wm:sm:p-6" @submit.prevent="submit">
    <p class="wm:text-sm wm:text-muted">{{ t.correctionScope }}</p>
    <form.Field name="remark" :validators="{ onChange: validate, onSubmit: validate }">
      <template #default="{ field }">
        <UFormField :label="t.correctionRemark" :error="field.state.meta.errors[0] ?? false">
          <UTextarea
            :model-value="field.state.value"
            :rows="4"
            class="wm:w-full"
            aria-required="true"
            data-autofocus
            data-testid="outbox-dispatch-correction"
            @update:model-value="(value: string) => field.handleChange(value)"
            @blur="field.handleBlur"
          />
        </UFormField>
      </template>
    </form.Field>
    <ErrorNotice v-if="command.message.value" :message="command.message.value" />
    <div class="wm:flex wm:flex-wrap wm:justify-end wm:gap-2">
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        :label="catalog.cancel"
        @click="emit('cancel')"
      />
      <UButton
        type="submit"
        :label="t.correctionSave"
        :aria-disabled="command.pending.value ? 'true' : undefined"
        data-testid="outbox-dispatch-correction-save"
      />
    </div>
  </form>
</template>

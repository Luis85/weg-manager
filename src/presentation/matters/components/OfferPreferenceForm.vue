<script setup lang="ts">
import { useForm } from "@tanstack/vue-form";
import { nextTick, onMounted, useTemplateRef } from "vue";
import {
  preferOffer,
  type OfferComparison,
  type OfferComparisonRow,
} from "../../../application/matters";
import { validOfferPreferenceReason } from "../../../domain/matters";
import { useCommand, useMessages } from "../../shell";
import OfferTextArea from "./OfferTextArea.vue";
import PanelFormFooter from "./PanelFormFooter.vue";

const props = defineProps<{ comparison: OfferComparison; offer: OfferComparisonRow }>();
const emit = defineEmits<{ done: []; cancel: [] }>();
const t = useMessages().matters.offers;
const command = useCommand(preferOffer);
const root = useTemplateRef<HTMLFormElement>("root");
const focusReason = () => {
  void nextTick(() =>
    root.value?.querySelector<HTMLElement>("[data-testid=offer-preference-reason]")?.focus(),
  );
};
onMounted(focusReason);
const form = useForm({
  defaultValues: {
    reason:
      props.comparison.preference?.id === props.offer.id ? props.comparison.preference.reason : "",
  },
  onSubmitInvalid: focusReason,
  onSubmit: async ({ value }) => {
    const outcome = await command.run(props.comparison, props.offer, value.reason);
    if (outcome._tag === "success") emit("done");
  },
});
const submit = () => {
  if (!command.pending.value) void form.handleSubmit();
};
</script>

<template>
  <form
    ref="root"
    novalidate
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="offer-preference-form"
    @submit.prevent="submit"
  >
    <h3 class="wm:text-sm wm:font-semibold">
      {{ t.reviewPreference(offer.values.version ?? t.unknown) }}
    </h3>
    <div class="wm:min-w-0">
      <form.Field
        name="reason"
        :validators="{
          onSubmit: ({ value }) =>
            validOfferPreferenceReason(value) ? undefined : t.invalidReason,
        }"
      >
        <template #default="{ field }">
          <OfferTextArea
            :label="t.reason"
            :value="field.state.value"
            :error="field.state.meta.errors[0] ?? false"
            :read-only="command.pending.value"
            test-id="offer-preference-reason"
            required
            @change="field.handleChange"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
    </div>
    <PanelFormFooter
      :message="command.message.value"
      :cancel="t.cancel"
      :apply="t.prefer"
      apply-id="offer-preference-save"
      :pending="command.pending.value"
      :blocked="command.pending.value"
      @cancel="emit('cancel')"
    />
  </form>
</template>

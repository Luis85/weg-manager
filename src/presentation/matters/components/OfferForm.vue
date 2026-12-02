<script setup lang="ts">
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, onMounted, useTemplateRef } from "vue";
import {
  createOffer,
  type OfferComparison,
  type OfferComparisonRow,
} from "../../../application/matters";
import { OFFER_PRICE_BASES, validateOffer, type OfferInput } from "../../../domain/matters";
import { ChoiceField, TextField } from "../../notes";
import { useCommand, useMessages } from "../../shell";
import OfferTextArea from "./OfferTextArea.vue";
import PanelFormFooter from "./PanelFormFooter.vue";

const props = defineProps<{
  comparison: OfferComparison;
  predecessor: OfferComparisonRow | undefined;
}>();
const emit = defineEmits<{ done: []; cancel: [] }>();
const t = useMessages().matters.offers;
const root = useTemplateRef<HTMLFormElement>("root");
const command = useCommand(createOffer);
const prior = props.predecessor?.values;
const defaultValues: OfferInput = {
  community_id: props.comparison.communityId,
  matter_id: props.comparison.matterId,
  supplier_id: prior?.supplier_id ?? "",
  source_id: prior?.source_id ?? "",
  version: "",
  scope_version: prior?.scope_version ?? "",
  amount_eur: prior?.amount_eur?.toString() ?? "",
  price_basis: prior?.price_basis ?? "unknown",
  execution_on: prior?.execution_on ?? "",
  valid_until: prior?.valid_until ?? "",
  exclusions: prior?.exclusions ?? "",
  supersedes_id: props.predecessor?.id ?? "",
};
const choiceFields = ["supplier_id", "source_id", "price_basis"] as const;
const textFields = [
  { key: "version", type: "text", required: true },
  { key: "scope_version", type: "text", required: false },
  { key: "amount_eur", type: "text", required: false },
  { key: "execution_on", type: "date", required: false },
  { key: "valid_until", type: "date", required: false },
] as const;
const priceBases = OFFER_PRICE_BASES.map((value) => ({ value, label: t.priceBases[value] }));
const choices = computed(() => ({
  supplier_id: [{ value: "", label: t.chooseSupplier }, ...props.comparison.suppliers],
  source_id: [{ value: "", label: t.chooseSource }, ...props.comparison.sources],
  price_basis: priceBases,
}));
const focus = (selector: string) => {
  void nextTick(() => root.value?.querySelector<HTMLElement>(selector)?.focus());
};
onMounted(() => focus("[data-autofocus]"));
const form = useForm({
  defaultValues,
  onSubmitInvalid: () => focus("[aria-invalid=true]"),
  onSubmit: async ({ value }) => {
    const outcome = await command.run(props.comparison, value, props.predecessor);
    if (outcome._tag === "success") emit("done");
  },
});
const validators = (key: keyof OfferInput) => ({
  onSubmit: ({ value }: { value: string }) => {
    const issue = validateOffer({ ...form.state.values, [key]: value }).find(
      (candidate) => candidate.key === key,
    );
    return issue === undefined ? undefined : t.issues[issue.code];
  },
});
const fixedSupplier = (key: string) => key === "supplier_id" && props.predecessor !== undefined;
const initialFocus = props.predecessor === undefined ? "supplier_id" : "source_id";
const title = props.predecessor === undefined ? t.add : t.revisionOf(prior?.version ?? t.unknown);
const submit = () => {
  if (!command.pending.value) void form.handleSubmit();
};
</script>

<template>
  <form
    ref="root"
    novalidate
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="offer-form"
    @submit.prevent="submit"
  >
    <h3 class="wm:text-sm wm:font-semibold">{{ title }}</h3>
    <div class="wm:grid wm:min-w-0 wm:gap-3 wm:sm:grid-cols-2">
      <form.Field
        v-for="name in choiceFields"
        :key="name"
        :name="name"
        :validators="validators(name)"
      >
        <template #default="{ field }">
          <ChoiceField
            :label="t.fields[name]"
            :value="field.state.value"
            :options="choices[name]"
            :error="field.state.meta.errors[0] ?? false"
            :test-id="`offer-field-${name}`"
            :required="name !== 'price_basis'"
            :disabled="fixedSupplier(name)"
            :blocked="command.pending.value"
            :autofocus="name === initialFocus"
            @change="field.handleChange"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
      <form.Field
        v-for="item in textFields"
        :key="item.key"
        :name="item.key"
        :validators="validators(item.key)"
      >
        <template #default="{ field }">
          <TextField
            :label="t.fields[item.key]"
            :value="field.state.value"
            :type="item.type"
            :error="field.state.meta.errors[0] ?? false"
            :test-id="`offer-field-${item.key}`"
            :required="item.required"
            :read-only="command.pending.value"
            @change="field.handleChange"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
    </div>
    <div class="wm:min-w-0">
      <form.Field name="exclusions" :validators="validators('exclusions')">
        <template #default="{ field }">
          <OfferTextArea
            :label="t.fields.exclusions"
            :value="field.state.value"
            :error="field.state.meta.errors[0] ?? false"
            :read-only="command.pending.value"
            test-id="offer-field-exclusions"
            @change="field.handleChange"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
    </div>
    <PanelFormFooter
      :message="command.message.value"
      :cancel="t.cancel"
      :apply="t.save"
      apply-id="offer-save"
      :pending="command.pending.value"
      :blocked="command.pending.value"
      @cancel="emit('cancel')"
    />
  </form>
</template>

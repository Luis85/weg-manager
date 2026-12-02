<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import type { OfferComparisonRow } from "../../../application/matters";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";

const props = defineProps<{
  row: OfferComparisonRow;
  preferenceReason: string | undefined;
  editing: boolean;
}>();
const emit = defineEmits<{ revise: [MouseEvent]; prefer: [MouseEvent] }>();
const t = useMessages().matters.offers;
const version = computed(() => props.row.values.version ?? t.unknown);
const supplier = computed(() => props.row.supplierLabel ?? t.unknown);
const source = computed(() => props.row.sourceLabel ?? t.unknown);
const ariaDisabled = computed(() => (props.editing ? "true" : undefined));
const details = computed(() => {
  const { amount_eur, execution_on, valid_until, exclusions, scope_version, price_basis } =
    props.row.values;
  const fields = [
    { key: "scope_version", value: scope_version },
    { key: "amount_eur", value: amount_eur === undefined ? undefined : t.formatAmount(amount_eur) },
    { key: "price_basis", value: t.priceBases[price_basis ?? "unknown"] },
    { key: "execution_on", value: execution_on },
    { key: "valid_until", value: valid_until },
    { key: "exclusions", value: exclusions },
  ] as const;
  return fields.map(({ key, value }) => ({ key, value: value ?? t.unknown }));
});
const actions = computed(() => {
  const preference = {
    id: "offer-prefer",
    label: t.prefer,
    title: t.reviewPreference(version.value),
    click: (event: MouseEvent) => emit("prefer", event),
  };
  if (props.row.previous) return [preference];
  return [
    {
      id: "offer-revise",
      label: t.revise,
      title: t.revisionOf(version.value),
      click: (event: MouseEvent) => emit("revise", event),
    },
    preference,
  ];
});
</script>

<template>
  <article
    data-testid="offer-row"
    :data-offer-id="row.id"
    :data-offer-version="version"
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
  >
    <header>
      <h4 class="wm:text-sm wm:font-semibold wm:wrap-anywhere">{{ version }}</h4>
      <p class="wm:text-sm" data-testid="offer-supplier">{{ supplier }}</p>
    </header>
    <p v-if="row.previous" class="wm:text-sm wm:text-muted" data-testid="offer-previous">
      {{ t.previous }}
    </p>
    <div v-if="preferenceReason !== undefined" class="wm:text-sm" data-testid="offer-preference">
      <p class="wm:font-medium">{{ t.preference }}</p>
      <p class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ preferenceReason }}</p>
      <p v-if="row.previous" class="wm:mt-1 wm:text-muted">{{ t.preferredOlder }}</p>
    </div>
    <dl class="wm:grid wm:gap-2 wm:text-sm">
      <div v-for="{ key, value } in details" :key="key">
        <dt class="wm:font-medium">{{ t.fields[key] }}</dt>
        <dd class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ value }}</dd>
      </div>
    </dl>
    <div class="wm:text-sm">
      <p class="wm:font-medium">{{ t.fields.source_id }}</p>
      <p class="wm:wrap-anywhere">{{ source }}</p>
      <OpenNoteButton v-if="row.sourcePath" :path="row.sourcePath" :name="source" />
    </div>
    <div v-if="row.comparable" class="wm:mt-auto wm:flex wm:flex-wrap wm:gap-2">
      <UButton
        v-for="action in actions"
        :key="action.id"
        type="button"
        size="sm"
        variant="outline"
        :label="action.label"
        :aria-label="action.title"
        :aria-disabled="ariaDisabled"
        :data-testid="action.id"
        @click="action.click"
      />
    </div>
    <p v-else class="wm:mt-auto wm:text-sm wm:text-muted">{{ t.unavailable }}</p>
  </article>
</template>

<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import { MATTERS, type Matter } from "../../../application/matters";
import type { OverviewData } from "../../../application/overview";
import { effectiveMatterUrgency } from "../../../domain/matters";
import { OpenNoteButton, cardKey } from "../../notes";
import { useMessages, useNavigate } from "../../shell";

const props = defineProps<{
  matter: Matter;
  community: string;
  dates: readonly OverviewData["deadlines"][number][];
}>();
const emit = defineEmits<{ edit: [event: MouseEvent] }>();
const catalog = useMessages();
const navigate = useNavigate();
const t = catalog.overview;
const title = computed(() => props.matter.values.outcome ?? props.matter.fileName);
const values = computed(() => props.matter.values);
const target = computed(() => {
  const { id } = props.matter;
  return id === undefined || cardKey(props.matter) !== `id:${id}`
    ? undefined
    : { ...MATTERS, matterId: id };
});
const mode = computed(() => effectiveMatterUrgency(values.value));
const urgent = computed(() => mode.value === "urgent");
const manual = computed(() => {
  const { urgency_reason, urgency_note } = values.value;
  if (mode.value === undefined) return "";
  const reason = urgency_reason === undefined ? undefined : t.urgency.reasons[urgency_reason];
  return [t.urgency[mode.value], reason, urgency_note].filter(Boolean).join(" · ");
});
const dueBasis = computed(() => {
  const { due_kind, due_checked } = values.value;
  const kind = due_kind === undefined ? undefined : catalog.matters.dueKinds[due_kind];
  const checked =
    due_checked === undefined ? t.matters.uncertainDue : catalog.matters.dueChecks[due_checked];
  return [kind, checked].filter(Boolean).join(" · ");
});
const dateLabel = (kind: "due" | "follow_up", day: string, status: string) =>
  [day, t.matters[kind], status, kind === "due" ? dueBasis.value : undefined]
    .filter(Boolean)
    .join(" · ");
const datesShown = computed(() => {
  const included = props.dates.map(({ kind, day, state }) => ({
    key: kind,
    text: dateLabel(kind, day, t.matters[state]),
    highlighted: mode.value !== "deferred",
  }));
  const specified = [
    { kind: "due", day: values.value.due_on },
    { kind: "follow_up", day: values.value.follow_up_on },
  ] as const;
  const later = specified.flatMap(({ kind, day }) =>
    day === undefined || included.some(({ key }) => key === kind)
      ? []
      : [{ key: kind, text: dateLabel(kind, day, t.matters.later), highlighted: false }],
  );
  return [...included, ...later];
});
</script>

<template>
  <li
    class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="overview-matter"
    :data-matter-id="matter.id"
  >
    <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1 wm:wrap-anywhere">
      <h4 class="wm:text-sm wm:font-semibold">{{ title }}</h4>
      <p class="wm:text-xs wm:text-muted">{{ community }}</p>
      <p
        v-if="manual"
        :class="urgent ? 'wm:text-warning' : undefined"
        class="wm:text-sm"
        data-testid="overview-urgency"
      >
        {{ manual }}
      </p>
      <p
        v-for="date in datesShown"
        :key="date.key"
        :class="date.highlighted ? 'wm:font-medium wm:text-warning' : undefined"
        class="wm:text-sm"
        data-testid="overview-deadline"
      >
        {{ date.text }}
      </p>
    </div>
    <div class="wm:flex wm:flex-wrap wm:gap-2">
      <UButton
        v-if="target"
        type="button"
        color="neutral"
        variant="outline"
        size="sm"
        :label="t.matters.open"
        :aria-label="t.matters.openFor(title)"
        data-testid="overview-open-matter"
        @click="navigate(target)"
      />
      <OpenNoteButton :path="matter.path" :name="title" />
      <UButton
        v-if="matter.editable"
        type="button"
        color="neutral"
        variant="outline"
        size="sm"
        :label="t.urgency.change"
        :aria-label="t.urgency.changeFor(title)"
        data-testid="overview-urgency-open"
        @click="emit('edit', $event)"
      />
      <span v-else class="wm:text-xs wm:text-muted">{{ t.matters.readOnly }}</span>
    </div>
  </li>
</template>

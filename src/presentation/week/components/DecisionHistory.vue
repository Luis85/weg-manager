<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import type { DecisionCard } from "../../../application/week";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";

defineProps<{
  cards: readonly {
    readonly card: DecisionCard;
    readonly title: string;
    readonly matter: string | undefined;
    readonly focusKey: string | undefined;
  }[];
  busy: boolean;
}>();
const emit = defineEmits<{ review: [matter: string] }>();
const t = useMessages().week;
const status = (card: DecisionCard) => t.decisionAction.states[card.values.status ?? "open"];
const reviewDate = (card: DecisionCard) =>
  card.values.review_on === undefined ? "" : t.decisionAction.deferredUntil(card.values.review_on);
</script>

<template>
  <section
    v-if="cards.length > 0"
    class="wm:flex wm:flex-col wm:gap-2"
    :aria-label="t.decisionAction.history"
    data-testid="decision-history"
  >
    <h4 class="wm:text-sm wm:font-semibold">{{ t.decisionAction.history }}</h4>
    <ul class="wm:flex wm:flex-col wm:gap-2">
      <li
        v-for="entry in cards"
        :key="entry.card.path"
        :data-card-key="entry.focusKey"
        :data-decision-id="entry.card.id"
        class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-2"
      >
        <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1 wm:text-sm">
          <span class="wm:font-medium wm:wrap-break-word">{{ entry.title }}</span>
          <span class="wm:text-xs wm:text-muted"
            >{{ status(entry.card) }} {{ reviewDate(entry.card) }}</span
          >
        </div>
        <UButton
          v-if="entry.matter !== undefined"
          type="button"
          size="sm"
          color="neutral"
          variant="outline"
          :label="t.decisionCard.review"
          :aria-label="t.decisionCard.reviewFor(entry.title)"
          :aria-disabled="busy ? 'true' : undefined"
          data-focus="edit"
          data-testid="decision-review"
          @click="emit('review', entry.matter)"
        />
        <OpenNoteButton v-else :path="entry.card.path" :name="entry.title" />
      </li>
    </ul>
  </section>
</template>

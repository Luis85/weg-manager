<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import type { ProductFeedback } from "../../../application/feedback";
import { splitReassessment } from "../../../domain/feedback";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";
import FeedbackHandoff from "./FeedbackHandoff.vue";
import FeedbackReassessment from "./FeedbackReassessment.vue";

const props = defineProps<{ record: ProductFeedback }>();
const emit = defineEmits<{ edit: [] }>();
const t = useMessages().feedback;
const title = computed(() => props.record.values.flow ?? props.record.fileName);
const fields = ["observation", "expectation", "impact", "version", "external_ref"] as const;
const details = computed(() =>
  fields.flatMap((field) => {
    const value = props.record.values[field];
    return value === undefined ? [] : [{ field, value }];
  }),
);
const history = computed(() =>
  (props.record.values.reassessments ?? []).map((value, index) => ({
    ...splitReassessment(value),
    key: index,
  })),
);
</script>

<template>
  <section class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4" data-testid="feedback-detail">
    <div class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2">
      <h3 class="wm:text-base wm:font-semibold">{{ title }}</h3>
      <UButton
        v-if="record.editable"
        type="button"
        color="neutral"
        variant="outline"
        :label="t.edit"
        data-testid="feedback-edit"
        @click="emit('edit')"
      />
      <OpenNoteButton v-else :path="record.path" :name="title" />
    </div>
    <dl class="wm:grid wm:gap-2 wm:text-sm">
      <div v-for="{ field, value } in details" :key="field">
        <dt class="wm:font-medium">{{ t.fields[field] }}</dt>
        <dd v-if="field === 'external_ref'">
          <a :href="value" class="wm:wrap-anywhere" target="_blank" rel="noopener noreferrer">{{
            value
          }}</a>
        </dd>
        <dd v-else class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ value }}</dd>
      </div>
    </dl>
    <section
      v-if="history.length > 0"
      class="wm:flex wm:flex-col wm:gap-1"
      data-testid="feedback-reassessments"
    >
      <h4 class="wm:text-sm wm:font-semibold">{{ t.fields.reassessments }}</h4>
      <ul class="wm:space-y-2 wm:text-sm">
        <li v-for="{ key, version, text } in history" :key="key">
          <p class="wm:font-medium">{{ version }}</p>
          <p class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ text }}</p>
        </li>
      </ul>
    </section>
    <template v-if="record.editable">
      <FeedbackReassessment :record="record" />
      <FeedbackHandoff :record="record" />
    </template>
    <p v-else class="wm:text-sm wm:text-muted">{{ t.readOnly }}</p>
  </section>
</template>

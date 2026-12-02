<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, shallowRef, useTemplateRef } from "vue";
import {
  copyProductFeedback,
  previewProductFeedback,
  type ProductFeedback,
  type ProductFeedbackPreview,
} from "../../../application/feedback";
import { validFeedbackDraft } from "../../../domain/feedback";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../../shell";
import FeedbackTextArea from "./FeedbackTextArea.vue";

const props = defineProps<{ record: ProductFeedback }>();
const t = useMessages().feedback;
const previewQuery = useQuery(previewProductFeedback);
const copyCommand = useCommand(copyProductFeedback);
const previewMessage = previewQuery.message;
const copyMessage = copyCommand.message;
const preview = shallowRef<ProductFeedbackPreview>();
const approval = shallowRef<string>();
const copied = shallowRef(false);
const shown = useTemplateRef<HTMLElement>("shown");
let revision = 0;

const clear = () => {
  revision += 1;
  preview.value = undefined;
  approval.value = undefined;
  copied.value = false;
};

const form = useForm({
  defaultValues: { text: "" },
  validators: {
    onSubmit: ({ value }) =>
      validFeedbackDraft(value.text) ? undefined : t.errors.handoff.draft.detail,
  },
  onSubmit: async ({ value }) => {
    clear();
    const requested = revision;
    const outcome = await previewQuery.run(props.record, value.text);
    if (requested !== revision || outcome._tag !== "success") return;
    preview.value = outcome.value;
    await nextTick();
    shown.value?.focus();
  },
});
const errors = form.useSelector((state) => state.errorMap.onSubmit);
const previewBusy = computed(() => previewQuery.pending.value || copyCommand.pending.value);
const copyBlocked = computed(() => approval.value === undefined || copyCommand.pending.value);
const submit = () => {
  if (!previewBusy.value) void form.handleSubmit();
};

const approve = (event: Event) => {
  const checked = (event.target as HTMLInputElement).checked;
  approval.value = checked ? preview.value?.fingerprint : undefined;
};

const copy = async () => {
  const current = preview.value;
  if (current === undefined || copyBlocked.value) return;
  const outcome = await copyCommand.run(current, approval.value);
  if (preview.value === current) copied.value = outcome._tag === "success";
};
</script>

<template>
  <section class="wm:flex wm:flex-col wm:gap-2">
    <h4 class="wm:text-sm wm:font-semibold">{{ t.handoff.title }}</h4>
    <p class="wm:text-sm wm:text-muted">{{ t.handoff.detail }}</p>
    <form class="wm:flex wm:flex-col wm:gap-2" novalidate @submit.prevent="submit">
      <form.Field name="text">
        <template #default="{ field }">
          <FeedbackTextArea
            :label="t.handoff.draft"
            :value="field.state.value"
            :error="errors ?? false"
            test-id="feedback-draft"
            @change="
              (text) => {
                field.handleChange(text);
                clear();
              }
            "
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
      <UButton
        type="submit"
        color="neutral"
        variant="outline"
        class="wm:self-start"
        :label="t.handoff.showPreview"
        :aria-disabled="previewBusy ? 'true' : undefined"
        data-testid="feedback-preview-action"
      />
    </form>
    <ErrorNotice v-if="previewMessage" :message="previewMessage" />
    <div v-if="preview" ref="shown" class="wm:flex wm:flex-col wm:gap-2" tabindex="-1">
      <h5 class="wm:text-sm wm:font-medium">{{ t.handoff.preview }}</h5>
      <p class="wm:whitespace-pre-wrap wm:wrap-anywhere wm:text-sm" data-testid="feedback-preview">
        {{ preview.text }}
      </p>
      <label class="wm:flex wm:items-center wm:gap-2 wm:text-sm">
        <input
          type="checkbox"
          :checked="approval !== undefined"
          data-testid="feedback-approve"
          @change="approve"
        />
        {{ t.handoff.approval }}
      </label>
      <UButton
        type="button"
        class="wm:self-start"
        :label="t.handoff.copy"
        :aria-disabled="copyBlocked ? 'true' : undefined"
        data-testid="feedback-copy"
        @click="copy"
      />
      <ErrorNotice v-if="copyMessage" :message="copyMessage" />
      <p v-if="copied" class="wm:text-sm" role="status" data-testid="feedback-copied">
        {{ t.handoff.copied }}
      </p>
    </div>
  </section>
</template>

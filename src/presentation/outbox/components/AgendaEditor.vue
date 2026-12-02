<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, shallowRef, useTemplateRef } from "vue";
import {
  previewAgenda,
  readAgendaChoices,
  saveAgenda,
  type AgendaPreview,
  type AgendaRequest,
} from "../../../application/outbox";
import type { UserMessage } from "../../../application/shell";
import { validAgendaSelection } from "../../../domain/outbox";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../../shell";
import AgendaReview from "./AgendaReview.vue";
import OutboxChoiceList from "./OutboxChoiceList.vue";

const props = defineProps<{ communityId: string }>();
const emit = defineEmits<{ saving: [value: boolean] }>();
const t = useMessages().outbox.agenda;
const choices = useQuery(readAgendaChoices);
const previewQuery = useQuery(previewAgenda);
const saveCommand = useCommand(saveAgenda);
const busy = computed(() => previewQuery.pending.value || saveCommand.pending.value);
const preview = shallowRef<AgendaPreview>();
const savedPath = shallowRef<string>();
const needsReload = shallowRef(false);
const inputInvalid = shallowRef(false);
const message = shallowRef<UserMessage>();
const selectionError = useTemplateRef<HTMLElement>("selectionError");
const review = useTemplateRef<HTMLElement>("review");
const failureRegion = useTemplateRef<HTMLElement>("failureRegion");
let reviewRevision = 0;

const defaults: AgendaRequest = { communityId: props.communityId, cardIds: [] };
const form = useForm({
  defaultValues: defaults,
  validators: { onSubmit: ({ value }) => (validAgendaSelection(value) ? undefined : t.selection) },
  onSubmitInvalid: () => {
    inputInvalid.value = true;
    void nextTick(() => selectionError.value?.focus());
  },
  onSubmit: async ({ value }) => {
    clearReview();
    const revision = reviewRevision;
    const result = await previewQuery.run(value);
    if (revision !== reviewRevision) return;
    if (result._tag === "failure") {
      message.value =
        result.error._tag === "InvalidOutputError" ? failure(t.selection) : result.message;
      needsReload.value = true;
      await nextTick();
      failureRegion.value?.focus();
    }
    if (result._tag !== "success") return;
    preview.value = result.value;
    await nextTick();
    review.value?.focus();
  },
});
const cardIds = form.useSelector((state) => state.values.cardIds);

function clearReview() {
  reviewRevision += 1;
  preview.value = undefined;
  savedPath.value = undefined;
  message.value = undefined;
  inputInvalid.value = false;
}

const load = async () => {
  clearReview();
  needsReload.value = false;
  form.setFieldValue("cardIds", []);
  const result = await choices.run(props.communityId);
  if (result._tag !== "failure") return;
  message.value = result.error._tag === "InvalidOutputError" ? failure(t.scope) : result.message;
  needsReload.value = true;
};
void load();

const select = (ids: string[]) => {
  form.setFieldValue("cardIds", ids);
  clearReview();
};

const submit = () => {
  if (!busy.value) void form.handleSubmit();
};

const save = async () => {
  if (preview.value === undefined || saveCommand.pending.value) return;
  emit("saving", true);
  const result = await saveCommand.run(preview.value);
  emit("saving", false);
  if (result._tag === "success") {
    savedPath.value = result.value.path;
    message.value = undefined;
    await nextTick();
    review.value?.focus();
  }
  if (result._tag !== "failure") return;
  if (result.error._tag === "InvalidOutputError") {
    clearReview();
    message.value = failure(t.stale);
    needsReload.value = true;
    await nextTick();
    failureRegion.value?.focus();
    return;
  }
  message.value = result.message;
};

function failure(detail: string): UserMessage {
  return { title: t.title, detail, severity: "warning" };
}
</script>

<template>
  <p v-if="choices.pending.value" class="wm:text-sm wm:text-muted" role="status">{{ t.loading }}</p>
  <p v-if="choices.value.value?.cards.length === 0" class="wm:text-sm wm:text-muted">
    {{ t.noCards }}
  </p>
  <form v-else-if="choices.value.value && !needsReload" novalidate @submit.prevent="submit">
    <fieldset :disabled="saveCommand.pending.value" class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4">
      <OutboxChoiceList
        :items="choices.value.value.cards"
        :selected="cardIds"
        :label="t.cards"
        :error="false"
        test-id="agenda-card"
        @change="select"
      />
      <p
        v-if="inputInvalid"
        ref="selectionError"
        tabindex="-1"
        class="wm:text-sm wm:text-error"
        role="alert"
        data-testid="agenda-selection-error"
      >
        {{ t.selection }}
      </p>
      <UButton
        type="submit"
        color="neutral"
        variant="outline"
        class="wm:self-start"
        :label="t.preview"
        :aria-disabled="busy"
        data-testid="agenda-preview-action"
      />
    </fieldset>
  </form>
  <div v-if="message" ref="failureRegion" tabindex="-1" data-testid="agenda-error">
    <ErrorNotice :message="message" />
  </div>
  <UButton
    v-if="needsReload"
    type="button"
    color="neutral"
    variant="outline"
    class="wm:self-start"
    :label="t.reload"
    data-testid="agenda-reload"
    @click="load"
  />
  <div v-if="preview" ref="review" tabindex="-1">
    <AgendaReview
      :text="preview.text"
      :saved-path="savedPath"
      :pending="saveCommand.pending.value"
      @save="save"
    />
  </div>
</template>

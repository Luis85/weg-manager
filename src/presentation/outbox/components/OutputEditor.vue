<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, shallowRef, useTemplateRef } from "vue";
import type { AppError } from "../../../application/errors";
import type { Note } from "../../../application/notes";
import {
  copyReviewedOutput,
  previewOutput,
  readOutputOptions,
  saveReviewedOutput,
  type OutputPreview,
} from "../../../application/outbox";
import {
  validOutputRequest,
  type OutputAudience,
  type OutputRequest,
} from "../../../domain/outbox";
import { GoogleDriveAction } from "../../google";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../../shell";
import OutputOptionsFields from "./OutputOptionsFields.vue";
import OutputReview from "./OutputReview.vue";
import OutputScopeFields from "./OutputScopeFields.vue";

const props = defineProps<{
  anchorId: string;
  choices: {
    readonly communityLabel: string;
    readonly matters: readonly { readonly id: string; readonly label: string }[];
    readonly recipients: readonly { readonly audience: OutputAudience; readonly label: string }[];
  };
}>();
const emit = defineEmits<{ reloadChoices: [] }>();
const t = useMessages().outbox.output;
const root = useTemplateRef<HTMLFormElement>("root");
const review = useTemplateRef<HTMLElement>("review");
const optionsQuery = useQuery(readOutputOptions);
const previewQuery = useQuery(previewOutput);
const saveCommand = useCommand(saveReviewedOutput);
const copyCommand = useCommand(copyReviewedOutput);
const operations = {
  options: optionsQuery,
  preview: previewQuery,
  save: saveCommand,
  copy: copyCommand,
};
const last = shallowRef<keyof typeof operations>();
const preview = shallowRef<OutputPreview>();
const saved = shallowRef<Note>();
const copied = shallowRef(false);
const expired = shallowRef(false);
const invalid = shallowRef(false);
const busy = computed(() => saveCommand.pending.value || copyCommand.pending.value);
const message = computed(() =>
  last.value === undefined ? undefined : operations[last.value].message.value,
);
let revision = 0;

const audienceKey = (audience: OutputAudience) =>
  audience.kind === "owners" ? audience.kind : `${audience.kind}:${audience.contactId}`;
const audiences = computed(
  () => new Map(props.choices.recipients.map(({ audience }) => [audienceKey(audience), audience])),
);
const recipientOptions = computed(() => [
  { value: "", label: t.chooseRecipient },
  ...props.choices.recipients.map(({ audience, label }) => ({
    value: audienceKey(audience),
    label,
  })),
]);
const matterOptions = computed(() =>
  props.choices.matters.map(({ id, label }) => ({ id, title: label })),
);

const defaults = {
  recipient: "",
  matterIds: [props.anchorId],
  sectionIds: [] as string[],
  attachmentPaths: [] as string[],
  confirmed: false,
};
const requestOf = (value: typeof defaults): OutputRequest | undefined => {
  const audience = audiences.value.get(value.recipient);
  if (audience === undefined) return undefined;
  return {
    anchorId: props.anchorId,
    audience,
    matterIds: value.matterIds,
    sectionIds: value.sectionIds,
    attachmentPaths: value.attachmentPaths,
  };
};
const form = useForm({
  defaultValues: defaults,
  validators: {
    onSubmit: ({ value }) => {
      const request = requestOf(value);
      return request !== undefined && validOutputRequest(request)
        ? undefined
        : t.errors.selection.detail;
    },
  },
  onSubmitInvalid: () => {
    invalid.value = true;
    void nextTick(() =>
      root.value
        ?.querySelector<HTMLElement>("[aria-invalid=true], [data-testid=output-selection-error]")
        ?.focus(),
    );
  },
  onSubmit: async ({ value }) => {
    const request = requestOf(value);
    if (request === undefined) return;
    invalidate();
    const current = revision;
    last.value = "preview";
    const result = await previewQuery.run(request);
    if (current !== revision) return;
    if (result._tag === "failure") recover(result.error);
    if (result._tag !== "success") return;
    preview.value = result.value;
    await nextTick();
    review.value?.focus();
  },
});
const recipient = form.useSelector((state) => state.values.recipient);
const matterIds = form.useSelector((state) => state.values.matterIds);
const sectionIds = form.useSelector((state) => state.values.sectionIds);
const attachmentPaths = form.useSelector((state) => state.values.attachmentPaths);
const confirmed = form.useSelector((state) => state.values.confirmed);
const options = computed(() =>
  recipient.value && !expired.value ? optionsQuery.value.value : undefined,
);
const recipientError = computed(() =>
  invalid.value && recipient.value === "" ? t.errors.selection.detail : false,
);
const selectionInvalid = computed(() => invalid.value && recipient.value !== "");
const needsReload = computed(() => expired.value || optionsQuery.error.value !== undefined);

function invalidate() {
  revision += 1;
  preview.value = undefined;
  saved.value = undefined;
  copied.value = false;
  invalid.value = false;
  last.value = undefined;
  form.setFieldValue("confirmed", false);
}

function recover(error: AppError) {
  if (error._tag !== "InvalidOutputError" || error.reason === "unreviewed") return;
  const failure = last.value;
  invalidate();
  last.value = failure;
  expired.value = true;
}

const loadOptions = () => {
  invalidate();
  expired.value = false;
  form.setFieldValue("sectionIds", []);
  form.setFieldValue("attachmentPaths", []);
  const scope = requestOf(form.state.values);
  if (scope === undefined) return;
  last.value = "options";
  void optionsQuery.run({
    anchorId: scope.anchorId,
    audience: scope.audience,
    matterIds: scope.matterIds,
  });
};
const reload = () => {
  const error = optionsQuery.error.value;
  if (error?._tag === "InvalidOutputError" && error.reason === "scope") {
    emit("reloadChoices");
    return;
  }
  loadOptions();
};
const changeRecipient = (value: string) => {
  form.setFieldValue("recipient", value);
  loadOptions();
};
const changeMatters = (value: string[]) => {
  form.setFieldValue("matterIds", value);
  loadOptions();
};
const changeSelection = (key: "sectionIds" | "attachmentPaths", value: string[]) => {
  form.setFieldValue(key, value);
  invalidate();
};
const submit = () => {
  if (!busy.value && !optionsQuery.pending.value && !previewQuery.pending.value && !expired.value)
    void form.handleSubmit();
};
const save = async () => {
  const current = preview.value;
  if (current === undefined || busy.value || !confirmed.value || saved.value !== undefined) return;
  last.value = "save";
  const result = await saveCommand.run(current, confirmed.value);
  if (result._tag === "failure") recover(result.error);
  if (result._tag !== "success") return;
  saved.value = result.value;
  await nextTick();
  review.value?.querySelector<HTMLElement>("[data-testid=output-copy]")?.focus();
};
const copy = async () => {
  if (preview.value === undefined || saved.value === undefined || busy.value) return;
  last.value = "copy";
  const result = await copyCommand.run(preview.value, saved.value);
  if (result._tag === "failure") recover(result.error);
  copied.value = result._tag === "success";
};
const savedOutputId = computed(() => (saved.value === undefined ? undefined : preview.value?.id));
</script>

<template>
  <form
    ref="root"
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4"
    novalidate
    @submit.prevent="submit"
  >
    <fieldset :disabled="busy" class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4">
      <OutputScopeFields
        :anchor-id="anchorId"
        :community="choices.communityLabel"
        :recipient="recipient"
        :recipient-options="recipientOptions"
        :recipient-error="recipientError"
        :matter-options="matterOptions"
        :matter-ids="matterIds"
        @recipient="changeRecipient"
        @matters="changeMatters"
      />
      <p v-if="optionsQuery.pending.value" role="status" class="wm:text-sm wm:text-muted">
        {{ t.loading }}
      </p>
      <OutputOptionsFields
        v-if="options"
        :sections="options.sections"
        :attachments="options.attachments"
        :section-ids="sectionIds"
        :attachment-paths="attachmentPaths"
        @sections="changeSelection('sectionIds', $event)"
        @attachments="changeSelection('attachmentPaths', $event)"
      />
      <p
        v-if="selectionInvalid"
        tabindex="-1"
        role="alert"
        class="wm:text-sm wm:text-error"
        data-testid="output-selection-error"
      >
        {{ t.errors.selection.detail }}
      </p>
      <UButton
        v-if="options"
        type="submit"
        color="neutral"
        variant="outline"
        class="wm:self-start"
        :label="t.preview"
        :aria-disabled="previewQuery.pending.value ? 'true' : undefined"
        data-testid="output-render-preview"
      />
    </fieldset>
    <ErrorNotice v-if="message" :message="message" />
    <UButton
      v-if="needsReload"
      type="button"
      color="neutral"
      variant="outline"
      class="wm:self-start"
      :label="t.reload"
      data-testid="output-reload"
      @click="reload"
    />
    <div v-if="preview" ref="review" tabindex="-1">
      <OutputReview
        :preview="preview"
        :confirmed="confirmed"
        :saved="saved"
        :busy="busy"
        :copied="copied"
        @confirm="form.setFieldValue('confirmed', $event)"
        @save="save"
        @copy="copy"
      />
    </div>
  </form>
  <GoogleDriveAction v-if="savedOutputId" :key="savedOutputId" :output-id="savedOutputId" />
</template>

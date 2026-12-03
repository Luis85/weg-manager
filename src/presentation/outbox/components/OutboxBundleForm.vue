<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, onScopeDispose, shallowRef, useTemplateRef, watch } from "vue";
import {
  createMessageBundle,
  previewMessageBundle,
  type MessageBundlePreview,
} from "../../../application/outbox";
import { validateMessageBundleInput } from "../../../domain/outbox";
import { TextField } from "../../notes";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../../shell";
import type { DraftGroup } from "../group";
import BundleReview from "./BundleReview.vue";
import OutboxAttachments from "./OutboxAttachments.vue";
import OutboxChoiceList from "./OutboxChoiceList.vue";

const props = defineProps<{ group: DraftGroup }>();
const emit = defineEmits<{ save: [id: string]; cancel: []; dirty: [value: boolean] }>();
const t = useMessages().outbox;
const root = useTemplateRef<HTMLFormElement>("root");
const review = useTemplateRef<HTMLElement>("review");
const preview = shallowRef<MessageBundlePreview>();
const query = useQuery(previewMessageBundle);
const create = useCommand(createMessageBundle);
const busy = computed(() => query.pending.value || create.pending.value);
const last = shallowRef<"preview" | "save">("preview");
const message = computed(() =>
  last.value === "save" ? create.message.value : query.message.value,
);
const currentParty = computed(() => preview.value?.items[0]);
const reviewedCommunity = computed(
  () => currentParty.value?.communityLabel ?? props.group.communityLabel,
);
const reviewedRecipient = computed(
  () => currentParty.value?.recipientLabel ?? props.group.recipientLabel,
);
const canSave = computed(() => preview.value !== undefined && !busy.value);
let version = 0;

const form = useForm({
  defaultValues: {
    occasion: "",
    draftIds: props.group.drafts.map(({ id }) => id),
    attachmentPaths: [] as string[],
  },
  onSubmitInvalid: () => {
    void nextTick(() => {
      const field = root.value?.querySelector<HTMLElement>("[aria-invalid=true]");
      const target = field?.matches("input") === true ? field : field?.querySelector("input");
      target?.focus();
    });
  },
  onSubmit: async ({ value }) => {
    const submitted = version;
    const outcome = await query.run({
      communityId: props.group.communityId,
      recipientId: props.group.recipientId,
      occasion: value.occasion,
      draftIds: value.draftIds,
    });
    if (outcome._tag !== "success" || submitted !== version) return;
    const paths = new Set(outcome.value.attachments.map(({ path }) => path));
    form.setFieldValue(
      "attachmentPaths",
      value.attachmentPaths.filter((path) => paths.has(path)),
    );
    preview.value = outcome.value;
    await nextTick();
    review.value?.focus();
  },
});
const occasion = form.useSelector((state) => state.values.occasion);
const drafts = form.useSelector((state) => state.values.draftIds);
const selectedPaths = form.useSelector((state) => state.values.attachmentPaths);
const externalPaths = computed(
  () =>
    preview.value?.attachments
      .filter((item) => item.disclosure === undefined && selectedPaths.value.includes(item.path))
      .map(({ path }) => path) ?? [],
);
const dirty = form.useSelector((state) => state.isDirty);
watch(
  [occasion, drafts],
  () => {
    version += 1;
    preview.value = undefined;
    form.setFieldValue("attachmentPaths", []);
  },
  { flush: "sync" },
);
watch(dirty, (value) => emit("dirty", value), { immediate: true });
onScopeDispose(() => emit("dirty", false));

const invalidOccasion = ({ value }: { value: string }) =>
  validateMessageBundleInput({ occasion: value, draftIds: drafts.value }).occasion === undefined
    ? undefined
    : t.occasionIssue;
const invalidDrafts = ({ value }: { value: readonly string[] }) =>
  validateMessageBundleInput({ occasion: occasion.value, draftIds: value }).draftIds === undefined
    ? undefined
    : t.selectionIssue;
const submit = () => {
  if (busy.value) return;
  last.value = "preview";
  void form.handleSubmit();
};
const save = async () => {
  const shown = preview.value;
  if (shown === undefined || busy.value) return;
  last.value = "save";
  const outcome = await create.run(shown, selectedPaths.value);
  if (outcome._tag === "success") emit("save", shown.id);
};
</script>

<template>
  <form
    ref="root"
    class="wm:flex wm:min-h-full wm:min-w-0 wm:flex-col wm:wrap-anywhere"
    novalidate
    data-testid="outbox-bundle-form"
    @submit.prevent="submit"
  >
    <div class="wm:flex wm:flex-1 wm:flex-col wm:gap-4 wm:p-4 wm:sm:p-6">
      <p class="wm:text-sm wm:font-medium">
        {{ group.communityLabel }} · {{ group.recipientLabel }}
      </p>
      <form.Field
        name="occasion"
        :validators="{ onChange: invalidOccasion, onSubmit: invalidOccasion }"
      >
        <template #default="{ field }">
          <TextField
            :label="t.occasion"
            :value="field.state.value"
            :error="field.state.meta.errors[0] ?? false"
            test-id="outbox-occasion"
            autofocus
            required
            @change="field.handleChange"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
      <form.Field
        name="draftIds"
        :validators="{ onChange: invalidDrafts, onSubmit: invalidDrafts }"
      >
        <template #default="{ field }">
          <OutboxChoiceList
            :items="group.drafts"
            :label="t.drafts"
            test-id="outbox-draft-choice"
            :selected="field.state.value"
            :error="field.state.meta.errors[0] ?? false"
            @change="field.handleChange"
          />
        </template>
      </form.Field>
      <UButton
        type="submit"
        class="wm:self-start"
        color="neutral"
        variant="outline"
        :label="t.review"
        :aria-disabled="busy ? 'true' : undefined"
        data-testid="outbox-bundle-render-preview"
      />
      <ErrorNotice v-if="message" :message="message" />
      <div v-if="preview" ref="review" tabindex="-1" class="wm:flex wm:flex-col wm:gap-4">
        <form.Field name="attachmentPaths">
          <template #default="{ field }">
            <OutboxAttachments
              :choices="preview.attachments"
              :selected="field.state.value"
              @change="field.handleChange"
            />
          </template>
        </form.Field>
        <BundleReview
          :text="preview.text"
          :attachment-paths="selectedPaths"
          :external-paths="externalPaths"
          :community="reviewedCommunity"
          :recipient="reviewedRecipient"
          :language="preview.language"
        />
      </div>
    </div>
    <div
      class="wm:sticky wm:bottom-0 wm:flex wm:flex-wrap wm:justify-end wm:gap-2 wm:border-t wm:border-default wm:bg-default wm:px-4 wm:py-3 wm:sm:px-6"
    >
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        :label="t.cancel"
        @click="emit('cancel')"
      />
      <UButton
        type="button"
        :label="t.save"
        :aria-disabled="canSave ? undefined : 'true'"
        data-testid="outbox-bundle-save"
        @click="save"
      />
    </div>
  </form>
</template>

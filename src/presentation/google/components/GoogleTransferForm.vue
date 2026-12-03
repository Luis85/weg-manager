<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import {
  executeGoogle,
  googleGmailRecipient,
  previewDrive,
  previewGmail,
  type GooglePreview,
} from "../../../application/google";
import type { DispatchPreview } from "../../../application/outbox";
import { validGoogleRecipients, validGoogleSubject } from "../../../domain/google";
import type { BundleLanguage } from "../../../domain/outbox";
import { TextField } from "../../notes";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../../shell";
import GoogleResult from "./GoogleResult.vue";
import GoogleReview from "./GoogleReview.vue";
import GoogleTransferChoices from "./GoogleTransferChoices.vue";

type DriveChoices = {
  readonly title: string;
  readonly recipientLabel: string;
  readonly recipientEmail?: string | undefined;
  readonly attachments: readonly { readonly name: string; readonly path: string }[];
};
type Source =
  | { readonly kind: "gmail"; readonly dispatch: DispatchPreview; readonly community: string }
  | { readonly kind: "drive"; readonly outputId: string; readonly choices: DriveChoices };

const { source } = defineProps<{ source: Source }>();
const t = useMessages().google;
const root = useTemplateRef<HTMLFormElement>("root");
const resultRoot = useTemplateRef<HTMLElement>("result");
const gmail = useQuery(previewGmail);
const drive = useQuery(previewDrive);
const recipient = useQuery(googleGmailRecipient);
const execute = useCommand(executeGoogle);
const shown = shallowRef<GooglePreview>();
const resultCommunity = shallowRef<string>();
const preview = source.kind === "gmail" ? gmail : drive;
const busy = computed(() => preview.pending.value || execute.pending.value);
const message = computed(
  () => execute.message.value ?? preview.message.value ?? recipient.message.value,
);
const languages =
  source.kind === "gmail" ? source.dispatch.texts.map(({ language }) => language) : [];
const hasNamedContact = source.kind === "gmail" && source.dispatch.recipient.kind === "contact";
const attachments =
  source.kind === "gmail"
    ? source.dispatch.attachmentPaths.map((path) => ({
        path,
        name: path.split("/").at(-1) ?? path,
      }))
    : source.choices.attachments;
const focusInput = (selector: string) => {
  void nextTick(() => root.value?.querySelector<HTMLElement>(selector)?.focus());
};

const form = useForm({
  defaultValues: {
    to: source.kind === "drive" ? (source.choices.recipientEmail ?? "") : "",
    cc: "",
    bcc: "",
    subject: source.kind === "gmail" ? source.dispatch.title : "",
    attachments: [] as readonly string[],
    languages: [] as readonly BundleLanguage[],
    document: false,
  },
  onSubmitInvalid: () => focusInput("[aria-invalid=true]"),
  onSubmit: async ({ value }) => {
    if (busy.value) return;
    shown.value = undefined;
    const outcome =
      source.kind === "gmail"
        ? await gmail.run(source.dispatch, value)
        : await drive.run(source.outputId, { ...value, recipients: value.to });
    if (outcome._tag === "success" && form.state.values === value) shown.value = outcome.value;
  },
});
const values = form.useSelector((state) => state.values);
watch(values, () => {
  shown.value = undefined;
});
const addressValidator = (required: boolean) => ({
  onSubmit: ({ value }: { value: string }) =>
    validGoogleRecipients(value, required) ? undefined : t.invalidAddress,
});
const subjectValidator = {
  onSubmit: ({ value }: { value: string }) =>
    validGoogleSubject(value) ? undefined : t.invalidSubject,
};
const textFields = [
  {
    name: "to" as const,
    label: source.kind === "gmail" ? t.to : t.recipients,
    required: true,
    validators: addressValidator(true),
  },
  ...(source.kind === "gmail" && !hasNamedContact
    ? [
        { name: "cc" as const, label: t.cc, required: false, validators: addressValidator(false) },
        {
          name: "bcc" as const,
          label: t.bcc,
          required: false,
          validators: addressValidator(false),
        },
      ]
    : []),
  ...(source.kind === "gmail"
    ? [{ name: "subject" as const, label: t.subject, required: true, validators: subjectValidator }]
    : []),
];
const confirm = async () => {
  const ready = shown.value;
  if (ready === undefined || busy.value) return;
  resultCommunity.value = ready.community;
  const result = await execute.run(ready);
  shown.value = undefined;
  if (result._tag === "success") void nextTick(() => resultRoot.value?.focus());
  else focusInput("[data-testid=google-prepare]");
};
onMounted(async () => {
  if (source.kind !== "gmail" || !hasNamedContact) return;
  const result = await recipient.run(source.dispatch);
  if (result._tag === "success" && result.value && form.state.values.to === "") {
    form.setFieldValue("to", result.value);
  }
});
</script>

<template>
  <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3" data-testid="google-transfer-form">
    <form
      ref="root"
      novalidate
      class="wm:flex wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
      @submit.prevent="form.handleSubmit"
    >
      <p v-if="source.kind === 'gmail'" class="wm:text-sm">{{ source.community }}</p>
      <p v-else class="wm:text-sm">
        {{ source.choices.title }} · {{ source.choices.recipientLabel }}
      </p>
      <form.Field
        v-for="entry in textFields"
        :key="entry.name"
        :name="entry.name"
        :validators="entry.validators"
      >
        <template #default="{ field }">
          <TextField
            :label="entry.label"
            :value="field.state.value"
            :error="field.state.meta.errors[0] ?? false"
            :read-only="busy"
            :help="entry.name !== 'subject' && !hasNamedContact ? t.addressesHelp : undefined"
            :required="entry.required"
            :test-id="`google-${entry.name}`"
            @change="field.handleChange"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
      <GoogleTransferChoices
        :languages="languages"
        :document-available="source.kind === 'drive'"
        :attachments="attachments"
        :selected="values"
        :busy="busy"
        @languages="form.setFieldValue('languages', $event)"
        @document="form.setFieldValue('document', $event)"
        @attachments="form.setFieldValue('attachments', $event)"
      />
      <UButton
        type="submit"
        variant="outline"
        class="wm:self-start"
        :disabled="busy"
        :loading="preview.pending.value"
        :label="t.prepare"
        data-testid="google-prepare"
      />
    </form>
    <ErrorNotice v-if="message" :message="message" />
    <GoogleReview v-if="shown" :preview="shown" :busy="busy" @confirm="confirm" />
    <div v-if="execute.value.value" ref="result" tabindex="-1">
      <GoogleResult
        :key="execute.value.value.id"
        :attempt="execute.value.value"
        :community="resultCommunity"
      />
    </div>
  </div>
</template>

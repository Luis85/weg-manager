<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import UFormField from "@nuxt/ui/components/FormField.vue";
import UTextarea from "@nuxt/ui/components/Textarea.vue";
import { computed, nextTick, onScopeDispose, useTemplateRef, watch } from "vue";
import type { DispatchPreview } from "../../../application/outbox";
import { DISPATCH_CHANNELS } from "../../../domain/outbox";
import { ChoiceField, TextField } from "../../notes";
import { ErrorNotice, useMessages } from "../../shell";
import { useDispatchForm } from "../use-dispatch-form";
import DispatchAudience from "./DispatchAudience.vue";
import DispatchSnapshot from "./DispatchSnapshot.vue";

const props = defineProps<{ preview: DispatchPreview; community: string }>();
const emit = defineEmits<{ saved: [id: string]; cancel: []; dirty: [value: boolean] }>();
const catalog = useMessages().outbox;
const t = catalog.dispatch;
const root = useTemplateRef<HTMLFormElement>("root");
const state = useDispatchForm(
  props.preview,
  (id) => emit("saved", id),
  () => {
    void nextTick(() => root.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  },
);
const { form, validators, submit, pending, message } = state;
const dirty = form.useSelector((data) => data.isDirty);
const languages = form.useSelector((data) => data.values.languages);
watch(dirty, (value) => emit("dirty", value), { immediate: true });
onScopeDispose(() => emit("dirty", false));
const visibleVersions = computed(() =>
  props.preview.texts.filter(({ language }) => languages.value.includes(language)),
);
const channels = [
  { value: "", label: t.chooseChannel },
  ...DISPATCH_CHANNELS.map((channel) => ({ value: channel, label: t.channels[channel] })),
];
</script>

<template>
  <form
    ref="root"
    class="wm:flex wm:min-h-full wm:flex-col"
    novalidate
    data-testid="outbox-dispatch-form"
    @submit.prevent="submit"
  >
    <div class="wm:flex wm:flex-1 wm:flex-col wm:gap-4 wm:p-4 wm:sm:p-6">
      <div class="wm:flex wm:flex-col wm:gap-1">
        <p class="wm:text-sm wm:font-semibold">{{ preview.title }} · {{ community }}</p>
        <p class="wm:text-sm wm:text-muted">{{ t.scopeNote }}</p>
      </div>
      <form.Field name="sentOn" :validators="validators('sentOn')">
        <template #default="{ field }">
          <TextField
            type="date"
            :label="t.date"
            :value="field.state.value"
            :error="field.state.meta.errors[0] ?? false"
            test-id="outbox-dispatch-date"
            autofocus
            required
            @change="field.handleChange"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
      <form.Field name="channel" :validators="validators('channel')">
        <template #default="{ field }">
          <ChoiceField
            :label="t.channel"
            :value="field.state.value"
            :options="channels"
            :error="field.state.meta.errors[0] ?? false"
            test-id="outbox-dispatch-channel"
            required
            @change="field.handleChange"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
      <DispatchAudience :recipient="preview.recipient" :state="state" />
      <DispatchSnapshot
        :text="preview.text"
        :versions="visibleVersions"
        :attachments="preview.attachmentPaths"
      />
      <form.Field name="messageRef">
        <template #default="{ field }">
          <TextField
            :label="t.reference"
            :value="field.state.value"
            :error="false"
            test-id="outbox-dispatch-reference"
            @change="field.handleChange"
          />
        </template>
      </form.Field>
      <form.Field name="note">
        <template #default="{ field }">
          <UFormField :label="t.comment">
            <UTextarea
              class="wm:w-full"
              :rows="3"
              :model-value="field.state.value"
              data-testid="outbox-dispatch-comment"
              @update:model-value="(value: string) => field.handleChange(value)"
            />
          </UFormField>
        </template>
      </form.Field>
      <ErrorNotice v-if="message" :message="message" />
    </div>
    <div
      class="wm:sticky wm:bottom-0 wm:flex wm:flex-wrap wm:justify-end wm:gap-2 wm:border-t wm:border-default wm:bg-default wm:px-4 wm:py-3 wm:sm:px-6"
    >
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        :label="catalog.cancel"
        @click="emit('cancel')"
      />
      <UButton
        type="submit"
        :label="t.save"
        :aria-disabled="pending ? 'true' : undefined"
        data-testid="outbox-dispatch-save"
      />
    </div>
  </form>
</template>

<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, onScopeDispose, useTemplateRef, watch } from "vue";
import type { Community } from "../../../application/communities";
import { matterList, matterListChanges } from "../../../application/matters";
import type { OwnerInformation } from "../../../application/outbox";
import { ChoiceField, TextField } from "../../notes";
import { ErrorNotice, useMessages, useStream } from "../../shell";
import { useOwnerInformationForm } from "../use-owner-information-form";
import OutboxChoiceList from "./OutboxChoiceList.vue";
import OwnerInformationOriginals from "./OwnerInformationOriginals.vue";
import OwnerInformationTextFields from "./OwnerInformationTextFields.vue";

const props = defineProps<{
  draft: OwnerInformation | undefined;
  communities: readonly Community[];
}>();
const emit = defineEmits<{ saved: [id: string]; cancel: []; dirty: [value: boolean] }>();
const t = useMessages().outbox;
const root = useTemplateRef<HTMLFormElement>("root");
const matters = useStream(matterList, matterListChanges);
const editor = useOwnerInformationForm({
  draft: props.draft,
  invalid: () => {
    void nextTick(() => {
      const invalid = root.value?.querySelector<HTMLElement>("[aria-invalid=true]");
      if (invalid?.matches("fieldset") === true) invalid.querySelector("input")?.focus();
      else invalid?.focus();
    });
  },
  saved: (id) => emit("saved", id),
});
const { form, validators, submit, pending, message } = editor;
const dirty = form.useSelector((state) => state.isDirty);
const community = form.useSelector((state) => state.values.community_id);
const included = form.useSelector((state) => state.values.matter_ids);
watch(dirty, (value) => emit("dirty", value), { immediate: true });
onScopeDispose(() => emit("dirty", false));

const communitiesForForm = computed(() => [
  { value: "", label: t.owner.chooseCommunity },
  ...props.communities.flatMap((row) =>
    row.id !== undefined && row.editable
      ? [{ value: row.id, label: row.values.name ?? row.fileName }]
      : [],
  ),
]);
const matterChoices = computed(() => {
  const eligible = matters.value.records.flatMap((row) =>
    row.id !== undefined && row.editable && row.values.community_id === community.value
      ? [{ id: row.id, title: row.values.outcome ?? row.fileName }]
      : [],
  );
  const listed = new Set(eligible.map(({ id }) => id));
  const missing = included.value.filter((id) => !listed.has(id)).map((id) => ({ id, title: id }));
  return [...eligible, ...missing];
});

const changeCommunity = (value: string) => {
  if (value === community.value || props.draft !== undefined) return;
  form.setFieldValue("community_id", value);
  form.setFieldValue("matter_ids", []);
  form.setFieldValue("attachment_paths", []);
};
</script>

<template>
  <form
    ref="root"
    class="wm:flex wm:min-h-full wm:flex-col"
    novalidate
    data-testid="outbox-owner-form"
    @submit.prevent="submit"
  >
    <div class="wm:flex wm:flex-1 wm:flex-col wm:gap-4 wm:p-4 wm:sm:p-6">
      <form.Field name="title" :validators="validators('title')">
        <template #default="{ field }">
          <TextField
            :label="t.owner.title"
            :value="field.state.value"
            :error="field.state.meta.errors[0] ?? false"
            test-id="outbox-owner-title"
            autofocus
            required
            @change="field.handleChange"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
      <form.Field name="community_id" :validators="validators('community_id')">
        <template #default="{ field }">
          <ChoiceField
            :label="t.community"
            :value="field.state.value"
            :options="communitiesForForm"
            :error="field.state.meta.errors[0] ?? false"
            :disabled="draft !== undefined"
            test-id="outbox-owner-community"
            required
            @change="changeCommunity"
            @blur="field.handleBlur"
          />
        </template>
      </form.Field>
      <p v-if="draft" class="wm:text-xs wm:text-muted">{{ t.owner.association }}</p>

      <OwnerInformationTextFields :state="editor" />

      <form.Field name="matter_ids" :validators="validators('matter_ids')">
        <template #default="{ field }">
          <OutboxChoiceList
            :items="matterChoices"
            :selected="field.state.value"
            :label="t.owner.matters"
            :error="field.state.meta.errors[0] ?? false"
            test-id="outbox-owner-matter"
            @change="field.handleChange"
          />
        </template>
      </form.Field>
      <p v-if="matterChoices.length === 0" class="wm:text-sm wm:text-muted">
        {{ t.owner.noMatters }}
      </p>
      <form.Field name="attachment_paths" :validators="validators('attachment_paths')">
        <template #default="{ field }">
          <OwnerInformationOriginals
            :community="community"
            :matters="included"
            :selected="field.state.value"
            @change="field.handleChange"
          />
          <p v-if="field.state.meta.errors[0]" class="wm:text-sm wm:text-error" role="alert">
            {{ field.state.meta.errors[0] }}
          </p>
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
        :label="t.cancel"
        @click="emit('cancel')"
      />
      <UButton
        type="submit"
        :label="t.owner.save"
        :aria-disabled="pending ? 'true' : undefined"
        data-testid="outbox-owner-save"
      />
    </div>
  </form>
</template>

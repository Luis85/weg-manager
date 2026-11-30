<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import UFormField from "@nuxt/ui/components/FormField.vue";
import UTextarea from "@nuxt/ui/components/Textarea.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, onScopeDispose, shallowRef, useTemplateRef, watchEffect } from "vue";
import type { Community } from "../../../application/communities";
import type { Matter } from "../../../application/matters";
import { confirmHandover } from "../../../application/week";
import { selectableIds } from "../../../domain/communities";
import {
  HANDOVER_FOCUS_LIMIT,
  validateHandover,
  type HandoverInput,
  type HandoverIssue,
} from "../../../domain/week";
import { ChoiceField } from "../../notes";
import { useCommand, useMessages } from "../../shell";
import HandoverFocusFields from "./HandoverFocusFields.vue";
import WeekActionFooter from "./WeekActionFooter.vue";

const props = defineProps<{
  scope: string | undefined;
  communities: readonly Community[];
  matters: readonly Matter[];
}>();
const emit = defineEmits<{
  saved: [];
  cancel: [];
  dirty: [value: boolean];
  busy: [value: boolean];
}>();
type Focus = HandoverInput["focuses"][number];
const t = useMessages().week.handover;
const root = useTemplateRef<HTMLFormElement>("root");
const command = useCommand(confirmHandover);
const attempted = shallowRef(false);
const initial: HandoverInput = {
  focuses: [],
  context: "",
  communityId: props.scope ?? "",
};
const form = useForm({
  defaultValues: initial,
  validators: {
    onSubmit: ({ value }) => (validateHandover(value).length === 0 ? undefined : true),
  },
  onSubmitInvalid: () => {
    void nextTick(() => root.value?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  },
  onSubmit: async ({ value }) => {
    const outcome = await command.run(value);
    if (outcome._tag === "success") emit("saved");
  },
});
const drafted = form.useSelector((state) => state.values);
const dirty = form.useSelector((state) => state.isDirty);
const busy = command.pending;
watchEffect(
  () => {
    emit("dirty", dirty.value);
    emit("busy", busy.value);
  },
  { flush: "sync" },
);
onScopeDispose(() => {
  emit("dirty", false);
  emit("busy", false);
});
const issues = computed(() => (attempted.value ? validateHandover(drafted.value) : []));
const issue = (key: HandoverIssue["key"], index?: number): string | false => {
  const match = issues.value.find((entry) => entry.key === key && entry.index === index);
  return match === undefined ? false : t.issues[match.code];
};
const rowErrors = (index: number) => ({
  text: issue("text", index),
  communityId: issue("focusCommunityId", index),
  matterId: issue("matterId", index),
});
const submit = () => {
  if (busy.value) return;
  attempted.value = true;
  void form.handleSubmit();
};
const cancel = () => {
  if (!busy.value) emit("cancel");
};
const availableCommunities = computed(() => {
  const valid = new Set(selectableIds(props.communities));
  return new Map(
    props.communities.flatMap(({ id, values, fileName }) =>
      id !== undefined && valid.has(id) ? [[id, values.name ?? fileName] as const] : [],
    ),
  );
});
const communityChoices = computed(() => [
  { value: "", label: t.chooseCommunity },
  ...[...availableCommunities.value].map(([value, label]) => ({ value, label })),
]);
const matterChoices = computed(() =>
  props.matters.flatMap((matter) => {
    const { id, editable, values } = matter;
    const community = availableCommunities.value.get(values.community_id ?? "");
    if (
      !editable ||
      id === undefined ||
      community === undefined ||
      values.community_id === undefined
    )
      return [];
    return [
      {
        value: id,
        label: `${values.outcome ?? matter.fileName} · ${community}`,
        communityId: values.community_id,
      },
    ];
  }),
);
const limit = computed(() => drafted.value.focuses.length >= HANDOVER_FOCUS_LIMIT);
const addFocus = () => {
  if (limit.value || busy.value) return;
  form.setFieldValue("focuses", [
    ...drafted.value.focuses,
    { text: "", communityId: initial.communityId, matterId: "" },
  ]);
  void nextTick(() =>
    root.value
      ?.querySelectorAll<HTMLElement>('[data-testid="handover-focus-text"]')
      .item(drafted.value.focuses.length - 1)
      ?.focus(),
  );
};
const changeFocus = (index: number, change: Partial<Focus>) =>
  form.setFieldValue(
    "focuses",
    drafted.value.focuses.map((focus, at) => (at === index ? { ...focus, ...change } : focus)),
  );
const removeFocus = (index: number) => {
  if (busy.value) return;
  form.setFieldValue(
    "focuses",
    drafted.value.focuses.filter((_, at) => at !== index),
  );
  root.value?.querySelector<HTMLElement>('[data-testid="handover-add-focus"]')?.focus();
};
</script>

<template>
  <form
    ref="root"
    class="wm:flex wm:flex-col wm:gap-4 wm:p-4 wm:sm:p-6"
    novalidate
    data-testid="handover-form"
    @submit.prevent="submit"
  >
    <p class="wm:text-sm wm:text-muted">{{ t.focusHelp }}</p>
    <form.Field name="focuses">
      <template #default="{ field }">
        <HandoverFocusFields
          v-for="(focus, index) in field.state.value"
          :key="index"
          :focus="focus"
          :number="index + 1"
          :matters="matterChoices"
          :communities="communityChoices"
          :errors="rowErrors(index)"
          @change="changeFocus(index, $event)"
          @remove="removeFocus(index)"
        />
      </template>
    </form.Field>
    <div>
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="t.addFocus"
        :disabled="limit || busy"
        data-autofocus
        data-testid="handover-add-focus"
        @click="addFocus"
      />
    </div>
    <p v-if="issue('focuses')" role="alert" class="wm:text-sm wm:text-error">
      {{ issue("focuses") }}
    </p>
    <form.Field name="context">
      <template #default="{ field }">
        <UFormField :label="t.context" :help="t.contextHelp" :error="issue('context')">
          <UTextarea
            class="wm:w-full"
            :rows="4"
            :model-value="field.state.value"
            data-testid="handover-context"
            @update:model-value="(value: string) => field.handleChange(value)"
            @blur="field.handleBlur"
          />
        </UFormField>
      </template>
    </form.Field>
    <form.Field v-if="drafted.focuses.length === 0" name="communityId">
      <template #default="{ field }">
        <ChoiceField
          :label="t.community"
          :value="field.state.value"
          :options="communityChoices"
          :error="issue('communityId')"
          test-id="handover-context-community"
          @change="field.handleChange"
          @blur="field.handleBlur"
        />
      </template>
    </form.Field>
    <WeekActionFooter
      :label="t.confirm"
      :pending="busy"
      :message="command.message.value"
      test-id="handover-confirm"
      @cancel="cancel"
    />
  </form>
</template>

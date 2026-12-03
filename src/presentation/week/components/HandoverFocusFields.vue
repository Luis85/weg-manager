<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import type { HandoverInput } from "../../../domain/week";
import { ChoiceField, TextField } from "../../notes";
import { useMessages } from "../../shell";

type Focus = HandoverInput["focuses"][number];
type Choice = { readonly value: string; readonly label: string };

const props = defineProps<{
  focus: Focus;
  number: number;
  matters: readonly (Choice & { readonly communityId: string })[];
  communities: readonly Choice[];
  errors: {
    readonly text: string | false;
    readonly communityId: string | false;
    readonly matterId: string | false;
  };
}>();
const emit = defineEmits<{ change: [value: Partial<Focus>]; remove: [] }>();
const t = useMessages().week.handover;
const chosen = computed(() => props.matters.find(({ value }) => value === props.focus.matterId));
const matterOptions = computed(() => {
  const options = [{ value: "", label: t.newNeed }, ...props.matters];
  if (props.focus.matterId !== "" && chosen.value === undefined) {
    options.push({ value: props.focus.matterId, label: t.matterUnavailable });
  }
  return options;
});
const matterIssue = computed(() =>
  props.focus.matterId !== "" && chosen.value?.communityId !== props.focus.communityId
    ? t.issues["focus.matter.invalid"]
    : props.errors.matterId,
);
const chooseMatter = (matterId: string) => {
  const communityId = props.matters.find(({ value }) => value === matterId)?.communityId;
  emit("change", { matterId, communityId: communityId ?? props.focus.communityId });
};
</script>

<template>
  <fieldset
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2 wm:border-l-2 wm:border-default wm:pl-3"
    data-testid="handover-form-focus"
  >
    <legend class="wm:mb-1 wm:text-sm wm:font-semibold">{{ t.focus(number) }}</legend>
    <TextField
      :label="t.focusText"
      :value="focus.text"
      :error="errors.text"
      test-id="handover-focus-text"
      required
      @change="(text) => emit('change', { text })"
    />
    <ChoiceField
      :label="t.focusMatter"
      :value="focus.matterId"
      :options="matterOptions"
      :error="matterIssue"
      test-id="handover-focus-matter"
      @change="chooseMatter"
    />
    <ChoiceField
      :label="t.community"
      :value="focus.communityId"
      :options="communities"
      :disabled="focus.matterId !== ''"
      :error="errors.communityId"
      test-id="handover-focus-community"
      required
      @change="(communityId) => emit('change', { communityId })"
    />
    <div>
      <UButton
        type="button"
        size="xs"
        color="neutral"
        variant="outline"
        :label="t.removeFocus(number)"
        data-testid="handover-remove-focus"
        @click="emit('remove')"
      />
    </div>
  </fieldset>
</template>

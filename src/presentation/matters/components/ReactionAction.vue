<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import type { Matter } from "../../../application/matters";
import { canRecordReaction } from "../../../domain/matters";
import { useMessages } from "../../shell";
import type { ReactionIntent } from "../reaction-intent";

const props = defineProps<{ matter: Matter }>();
const emit = defineEmits<{ open: [intent: ReactionIntent] }>();
const t = useMessages().matters.reactions;
const available = computed(
  () =>
    props.matter.editable &&
    props.matter.id !== undefined &&
    props.matter.values.community_id !== undefined &&
    canRecordReaction(props.matter.values),
);
</script>

<template>
  <UButton
    v-if="available"
    type="button"
    size="sm"
    color="neutral"
    variant="outline"
    :label="t.open"
    data-testid="reaction-open"
    @click="emit('open', { matter, trigger: $event.currentTarget as HTMLElement })"
  />
</template>

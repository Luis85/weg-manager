<script setup lang="ts">
import type { Matter, SourceCaptureProgress } from "../../../application/matters";
import { useSourceForm } from "../use-source-form";
import SourceCaptureFields from "./SourceCaptureFields.vue";
import SourceCaptureRecovery from "./SourceCaptureRecovery.vue";

const props = defineProps<{
  matter: Matter;
  today: string;
  recovery: SourceCaptureProgress | undefined;
}>();
const emit = defineEmits<{ done: []; cancel: [] }>();
const state = useSourceForm(
  () => props.matter,
  props.today,
  () => props.recovery,
  () => emit("done"),
);
const { command, recover } = state;
</script>

<template>
  <SourceCaptureRecovery
    v-if="recovery"
    :recovery="recovery"
    :pending="command.pending.value"
    :message="command.message.value"
    @resume="recover('resume')"
    @end="recover('end')"
  />
  <SourceCaptureFields v-else :state="state" @cancel="emit('cancel')" />
</template>

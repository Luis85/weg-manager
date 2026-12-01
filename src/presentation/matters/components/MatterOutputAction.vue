<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useMessages, useNavigate } from "../../shell";

const props = defineProps<{ matterId: string | undefined }>();
const t = useMessages().outbox.output;
const navigate = useNavigate();
const start = () => {
  if (props.matterId !== undefined) navigate({ name: "output", matterId: props.matterId });
};
</script>

<template>
  <UButton
    v-if="matterId !== undefined"
    type="button"
    size="sm"
    color="neutral"
    variant="outline"
    :label="t.open"
    data-testid="matter-output-open"
    @click="start"
  />
</template>

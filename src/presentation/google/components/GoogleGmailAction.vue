<script setup lang="ts">
import type { DispatchPreview } from "../../../application/outbox";
import GoogleAction from "./GoogleAction.vue";
import GoogleTransferForm from "./GoogleTransferForm.vue";

defineProps<{ dispatch: DispatchPreview; community: string }>();
</script>

<template>
  <GoogleAction service="gmail">
    <GoogleTransferForm :source="{ kind: 'gmail', dispatch, community }" />
  </GoogleAction>
</template>

<script setup lang="ts">
import GoogleAction from "./GoogleAction.vue";
import GoogleDriveForm from "./GoogleDriveForm.vue";

defineProps<{ outputId: string }>();
</script>

<template>
  <GoogleAction service="drive">
    <GoogleDriveForm :key="outputId" :output-id="outputId" />
  </GoogleAction>
</template>

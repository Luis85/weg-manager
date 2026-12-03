<script setup lang="ts">
import { onMounted } from "vue";
import { googleDriveChoices } from "../../../application/google";
import { ErrorNotice, useMessages, useQuery } from "../../shell";
import GoogleTransferForm from "./GoogleTransferForm.vue";

const props = defineProps<{ outputId: string }>();
const t = useMessages().google;
const read = useQuery(googleDriveChoices);
onMounted(() => void read.run(props.outputId));
</script>

<template>
  <p v-if="read.pending.value" role="status" class="wm:text-sm">{{ t.loading }}</p>
  <ErrorNotice v-if="read.message.value" :message="read.message.value" />
  <GoogleTransferForm
    v-if="read.value.value"
    :source="{ kind: 'drive', outputId, choices: read.value.value }"
  />
</template>

<script setup lang="ts">
import { ChoiceField } from "../../notes";
import { useMessages } from "../../shell";
import OutboxChoiceList from "./OutboxChoiceList.vue";

defineProps<{
  anchorId: string;
  community: string;
  recipient: string;
  recipientOptions: readonly { readonly value: string; readonly label: string }[];
  recipientError: string | false;
  matterOptions: readonly { readonly id: string; readonly title: string }[];
  matterIds: readonly string[];
}>();
const emit = defineEmits<{ recipient: [id: string]; matters: [ids: string[]] }>();
const t = useMessages().outbox.output;
</script>

<template>
  <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4">
    <p class="wm:text-sm">
      <strong>{{ t.labels.community }}</strong> · {{ community }}
    </p>
    <ChoiceField
      :label="t.labels.recipient"
      :value="recipient"
      :options="recipientOptions"
      :error="recipientError"
      test-id="output-recipient"
      required
      @change="emit('recipient', $event)"
    />
    <OutboxChoiceList
      :items="matterOptions"
      :label="t.matters"
      :selected="matterIds"
      :locked="anchorId"
      :error="false"
      test-id="output-matter-choice"
      @change="emit('matters', $event)"
    />
  </div>
</template>

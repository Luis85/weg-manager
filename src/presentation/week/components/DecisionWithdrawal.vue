<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import UModal from "@nuxt/ui/components/Modal.vue";
import { shallowRef, useTemplateRef } from "vue";
import { withdrawDecision, type DecisionCard } from "../../../application/week";
import { ErrorNotice, useCommand, useMessages, useModal } from "../../shell";

const props = defineProps<{ card: DecisionCard; blocked: boolean }>();
const emit = defineEmits<{ withdrawn: [] }>();
const t = useMessages().week.followUp;
const open = shallowRef(false);
const root = useTemplateRef<HTMLElement>("root");
const command = useCommand(withdrawDecision);
const content = useModal(
  () => open.value,
  () => root.value?.querySelector<HTMLElement>("[data-testid=decision-withdraw]")?.focus(),
);
const ask = () => {
  if (!props.blocked) open.value = true;
};
const confirm = async () => {
  if (command.pending.value) return;
  const outcome = await command.run(props.card);
  if (outcome._tag !== "success") return;
  open.value = false;
  emit("withdrawn");
};
</script>

<template>
  <div ref="root">
    <UButton
      type="button"
      color="error"
      variant="outline"
      :label="t.withdraw"
      :aria-disabled="blocked ? 'true' : undefined"
      data-testid="decision-withdraw"
      @click="ask"
    />
    <UModal
      v-model:open="open"
      :title="t.withdrawTitle"
      :description="t.withdrawDetail"
      :content="content"
    >
      <template #body>
        <ErrorNotice v-if="command.message.value" :message="command.message.value" />
      </template>
      <template #footer>
        <UButton
          type="button"
          color="neutral"
          variant="outline"
          :label="t.cancel"
          data-autofocus
          @click="open = false"
        />
        <UButton
          type="button"
          color="error"
          :label="t.withdraw"
          :aria-disabled="command.pending.value ? 'true' : undefined"
          data-testid="decision-withdraw-confirm"
          @click="confirm"
        />
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { computed } from "vue";
import type { ChatPilotPreview, runChatPilot } from "../../application/chat";
import { useMessages } from "../shell";

type Consent = Parameters<typeof runChatPilot>[1];

const props = defineProps<{
  preview?: ChatPilotPreview | undefined;
  ready: boolean;
  finished: boolean;
}>();
const emit = defineEmits<{ launch: [consent: Consent] }>();
const { pilot: t, prompt } = useMessages().chat;
const checks = ["personalPlan", "creditsOff", "isolatedEnvironment"] as const;
const controlIds = {
  personalPlan: "chat-pilot-personal-plan",
  creditsOff: "chat-pilot-credits-off",
  isolatedEnvironment: "chat-pilot-isolated",
};
const canAttest = computed(() => props.preview !== undefined && props.ready);
const form = useForm({
  defaultValues: { personalPlan: false, creditsOff: false, isolatedEnvironment: false },
  onSubmit: ({ value }) => {
    if (canAttest.value && checks.every((check) => value[check])) {
      emit("launch", { ...value, requestApproved: true });
    }
  },
});
const verified = form.useStore((state) => checks.every((check) => state.values[check]));
</script>

<template>
  <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3">
    <section
      v-if="preview"
      tabindex="-1"
      :aria-label="t.preview"
      class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-3"
      data-testid="chat-pilot-preview"
    >
      <h4 class="wm:text-base wm:font-semibold">{{ t.preview }}</h4>
      <div>
        <p class="wm:text-sm wm:font-medium">{{ prompt }}</p>
        <p class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ preview.prompt }}</p>
      </div>
      <dl class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2">
        <div v-for="excerpt in preview.context" :key="excerpt.id">
          <dt class="wm:text-sm wm:font-medium">{{ t.samples[excerpt.id].title }}</dt>
          <dd class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ excerpt.text }}</dd>
        </div>
      </dl>
    </section>
    <form
      v-if="!finished"
      class="wm:flex wm:flex-col wm:items-start wm:gap-3"
      @submit.prevent="form.handleSubmit()"
    >
      <fieldset :disabled="!canAttest" class="wm:flex wm:flex-col wm:gap-1">
        <legend class="wm:text-sm wm:font-medium">{{ t.evidence }}</legend>
        <p class="wm:text-sm wm:text-muted">{{ t.evidenceHint }}</p>
        <form.Field v-for="check in checks" :key="check" :name="check">
          <template #default="{ field }">
            <label class="wm:flex wm:min-h-8 wm:items-center wm:gap-2">
              <input
                type="checkbox"
                :checked="field.state.value"
                :data-testid="controlIds[check]"
                @change="field.handleChange(($event.target as HTMLInputElement).checked)"
              />
              <span>{{ t[check] }}</span>
            </label>
          </template>
        </form.Field>
      </fieldset>
      <UButton
        type="submit"
        :label="t.launch"
        :disabled="!canAttest || !verified"
        data-testid="chat-pilot-launch"
      />
    </form>
  </div>
</template>

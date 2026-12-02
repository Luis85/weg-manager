<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, useId } from "vue";
import { useMessages } from "../../shell";

const props = defineProps<{
  readonly matterDone: boolean;
  readonly managerDone: boolean;
  readonly selectedManager: boolean;
  readonly communityName: string;
}>();
const emit = defineEmits<{ matter: []; manager: []; dismiss: [] }>();
const t = useMessages().overview.firstSteps;
const heading = useId();
const done = computed(() => 1 + Number(props.matterDone) + Number(props.managerDone));
</script>

<template>
  <section
    :aria-labelledby="heading"
    class="wm:flex wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="first-steps"
  >
    <h3 :id="heading" class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
    <p v-if="matterDone && managerDone" class="wm:text-sm" data-testid="first-steps-complete">
      {{ t.complete }}
    </p>
    <template v-else>
      <p class="wm:text-sm wm:text-muted" data-testid="first-steps-progress">
        {{ t.progress(done, 3) }}
      </p>
      <ul class="wm:flex wm:flex-col wm:gap-2 wm:text-sm">
        <li>{{ t.community }} · {{ t.done }}</li>
        <li class="wm:flex wm:flex-wrap wm:items-center wm:gap-2">
          <template v-if="matterDone">{{ t.matter }} · {{ t.done }}</template>
          <template v-else>
            <UButton
              type="button"
              size="sm"
              :label="t.matter"
              data-testid="first-steps-matter"
              @click="emit('matter')"
            />
            <span v-if="!selectedManager" class="wm:text-muted">{{
              t.needManager(communityName)
            }}</span>
          </template>
        </li>
        <li>
          <template v-if="managerDone">{{ t.manager }} · {{ t.done }}</template>
          <UButton
            v-else
            type="button"
            size="sm"
            color="neutral"
            variant="outline"
            :label="t.manager"
            data-testid="first-steps-manager"
            @click="emit('manager')"
          />
        </li>
      </ul>
    </template>
    <UButton
      type="button"
      size="sm"
      color="neutral"
      variant="ghost"
      class="wm:self-start"
      :label="t.hide"
      data-testid="first-steps-dismiss"
      @click="emit('dismiss')"
    />
  </section>
</template>

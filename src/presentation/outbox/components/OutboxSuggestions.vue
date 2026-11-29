<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useMessages } from "../../shell";
import type { DraftGroup } from "../group";

defineProps<{ groups: readonly DraftGroup[]; activeKey: string | undefined; ready: boolean }>();
const emit = defineEmits<{ begin: [group: DraftGroup] }>();
const t = useMessages().outbox;
</script>

<template>
  <section class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.suggestions">
    <h3 class="wm:text-base wm:font-semibold">{{ t.suggestions }}</h3>
    <p v-if="ready && groups.length === 0" class="wm:text-sm wm:text-muted">
      {{ t.noSuggestions }}
    </p>
    <ul class="wm:flex wm:flex-col wm:gap-2">
      <li
        v-for="group in groups"
        :key="group.key"
        class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
        data-testid="outbox-suggestion"
      >
        <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1">
          <h4 class="wm:text-sm wm:font-semibold">
            {{ group.communityLabel }} · {{ group.recipientLabel }}
          </h4>
          <ul class="wm:flex wm:flex-col wm:gap-1 wm:text-sm wm:text-muted">
            <li v-for="draft in group.drafts" :key="draft.id">{{ draft.title }}</li>
          </ul>
        </div>
        <UButton
          type="button"
          size="sm"
          color="neutral"
          variant="outline"
          :label="t.build"
          :aria-label="t.buildFor(group.communityLabel, group.recipientLabel)"
          :data-focus="group.key === activeKey ? 'add' : undefined"
          data-testid="outbox-build"
          @click="emit('begin', group)"
        />
      </li>
    </ul>
  </section>
</template>

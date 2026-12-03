<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useMessages } from "../../shell";
import SegmentSwitch from "./SegmentSwitch.vue";

type Segment = "matters" | "todos";
defineProps<{
  visible: boolean;
  showAdd: boolean;
  addEnabled: boolean;
  folder: string;
  segment: Segment;
}>();
const emit = defineEmits<{ add: []; change: [segment: Segment] }>();
const t = useMessages().matters;
const segments = [
  { value: "matters", label: t.todos.segments.matters },
  { value: "todos", label: t.todos.segments.todos },
] as const;
</script>

<template>
  <template v-if="visible">
    <header class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-2">
      <div class="wm:flex wm:flex-col wm:gap-1">
        <h2 class="wm:text-lg wm:font-semibold">{{ t.screen.title }}</h2>
        <p class="wm:text-sm wm:text-muted wm:wrap-break-word" data-testid="matters-intro">
          {{ t.screen.intro(folder) }}
        </p>
      </div>
      <UButton
        v-if="showAdd"
        type="button"
        icon="i-lucide-plus"
        :label="t.screen.add"
        :disabled="!addEnabled"
        data-focus="add"
        data-testid="matter-add"
        @click="emit('add')"
      />
    </header>
    <SegmentSwitch
      :segments="segments"
      :current="segment"
      :label="t.todos.segments.label"
      @change="(next) => emit('change', next)"
    />
  </template>
</template>

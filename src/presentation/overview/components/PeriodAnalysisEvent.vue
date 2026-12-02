<script setup lang="ts">
import type { AnalysisEvent } from "../../../application/overview";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";

defineProps<{ label: string; event: AnalysisEvent | undefined }>();
const t = useMessages().overview.analysis;
</script>

<template>
  <div v-if="event" class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1">
    <dt class="wm:font-medium">{{ label }}</dt>
    <dd class="wm:m-0 wm:wrap-break-word">
      <p>{{ event.occurredOn ?? t.unknownDate }} · {{ event.text }}</p>
      <p class="wm:text-muted">{{ event.source?.label ?? t.missingSource }}</p>
      <OpenNoteButton
        v-if="event.source?.path"
        :path="event.source.path"
        :name="event.source.label"
      />
    </dd>
  </div>
</template>

<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed } from "vue";
import { exportHandoff } from "../../../application/outbox";
import type { OutputAudience } from "../../../domain/outbox";
import { ErrorNotice, useCommand, useMessages } from "../../shell";

const props = defineProps<{
  outputId: string;
  audience: OutputAudience["kind"];
  busy?: boolean;
  fromHistory?: boolean;
}>();
const t = useMessages().outbox.output.handoff;
const command = useCommand(exportHandoff);
const inactive = computed(() => props.busy || command.pending.value);
const archive = command.value;
const downloadUrl = computed(() => {
  const url = archive.value?.url;
  return url?.startsWith("app://") === true ? url : undefined;
});

const save = () => {
  if (!inactive.value) void command.run(props.outputId);
};
</script>

<template>
  <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2">
    <div class="wm:flex wm:flex-wrap wm:items-center wm:gap-x-3 wm:gap-y-2">
      <p class="wm:text-sm wm:text-muted" data-testid="output-package-context">
        {{ t.context[audience] }}
      </p>
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        :label="t.save"
        :aria-disabled="inactive ? 'true' : undefined"
        :data-testid="fromHistory ? 'output-package-saved-save' : 'output-package-save'"
        @click="save"
      />
    </div>
    <ErrorNotice
      v-if="command.message.value"
      :message="command.message.value"
      data-testid="output-package-error"
    />
    <div v-if="archive" class="wm:flex wm:flex-col wm:gap-1 wm:text-sm">
      <p role="status" class="wm:wrap-anywhere">
        {{ t.saved }} <code data-testid="output-package-path">{{ archive.path }}</code>
      </p>
      <a
        v-if="downloadUrl"
        :href="downloadUrl"
        :download="archive.path.split('/').at(-1)"
        class="wm:self-start"
        data-testid="output-package-download"
      >
        {{ t.download }}
      </a>
    </div>
  </div>
</template>

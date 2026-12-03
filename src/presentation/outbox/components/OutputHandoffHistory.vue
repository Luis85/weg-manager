<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { shallowRef, useId } from "vue";
import { readHandoffChoices } from "../../../application/outbox";
import { GoogleDriveAction } from "../../google";
import { ErrorNotice, useMessages, useQuery } from "../../shell";
import OutputPackageAction from "./OutputPackageAction.vue";

const props = defineProps<{ anchorId: string }>();
const t = useMessages().outbox.output.handoff;
const expanded = shallowRef(false);
const panelId = useId();
const history = useQuery(readHandoffChoices);
const rows = history.value;

const toggle = () => {
  expanded.value = !expanded.value;
  if (expanded.value) void history.run(props.anchorId);
};
</script>

<template>
  <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2">
    <UButton
      type="button"
      color="neutral"
      variant="outline"
      class="wm:self-start"
      :label="t.savedOutputs"
      :aria-expanded="expanded"
      :aria-controls="panelId"
      data-testid="output-saved-outputs"
      @click="toggle"
    />
    <div v-show="expanded" :id="panelId" class="wm:flex wm:flex-col wm:gap-2">
      <p v-if="history.pending.value" role="status" class="wm:text-sm wm:text-muted">
        {{ t.loading }}
      </p>
      <ErrorNotice v-else-if="history.message.value" :message="history.message.value" />
      <ul v-else-if="rows?.length" class="wm:flex wm:flex-col wm:gap-2">
        <li
          v-for="row in rows"
          :key="row.id"
          class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-3"
          data-testid="output-saved-output"
        >
          <div class="wm:wrap-anywhere">
            <p class="wm:font-medium">{{ row.title }}</p>
            <p class="wm:text-sm wm:text-muted">{{ row.recipientLabel }} · {{ row.asOf }}</p>
          </div>
          <OutputPackageAction :output-id="row.id" :audience="row.audience" from-history />
          <GoogleDriveAction :output-id="row.id" />
        </li>
      </ul>
      <p v-else-if="rows" class="wm:text-sm wm:text-muted">{{ t.empty }}</p>
    </div>
  </div>
</template>

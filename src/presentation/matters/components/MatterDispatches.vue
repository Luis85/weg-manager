<script setup lang="ts">
import {
  dispatchCorrectionList,
  dispatchCorrectionListChanges,
  type Dispatch,
} from "../../../application/outbox";
import { OpenNoteButton } from "../../notes";
import { useMessages, useStream } from "../../shell";

defineProps<{ entries: readonly Dispatch[] }>();
const t = useMessages().outbox.dispatch;
const corrections = useStream(dispatchCorrectionList, dispatchCorrectionListChanges);
const linked = ({ id, values }: Dispatch) => {
  if (id === undefined || values.community_id === undefined) return [];
  return corrections.value.records.filter(
    ({ values: correction }) =>
      correction.dispatch_id === id && correction.community_id === values.community_id,
  );
};
const facts = ({ values }: Dispatch): string => {
  const channel = values.channel === undefined ? undefined : t.channels[values.channel];
  return [values.sent_on, channel, values.recipient_label].filter(Boolean).join(" · ");
};
</script>

<template>
  <section v-if="entries.length > 0" class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.history">
    <h4 class="wm:text-sm wm:font-semibold">{{ t.history }}</h4>
    <ul class="wm:flex wm:flex-col wm:gap-2">
      <li
        v-for="entry in entries"
        :key="entry.path"
        class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2 wm:border-l-2 wm:border-default wm:pl-2"
        data-testid="matter-dispatch"
      >
        <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1 wm:text-sm">
          <p class="wm:font-medium wm:wrap-anywhere">{{ entry.values.title ?? entry.fileName }}</p>
          <p class="wm:text-xs wm:text-muted">{{ facts(entry) }}</p>
          <div
            v-for="correction in linked(entry)"
            :key="correction.path"
            class="wm:text-xs"
            data-testid="matter-dispatch-correction"
          >
            {{ t.correctionRemark }} · {{ correction.values.corrected_on }}
            <p class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ correction.values.remark }}</p>
          </div>
        </div>
        <OpenNoteButton :path="entry.path" :name="entry.values.title ?? entry.fileName" />
      </li>
    </ul>
  </section>
</template>

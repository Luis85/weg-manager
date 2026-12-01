<script setup lang="ts">
import { computed } from "vue";
import type { Dispatch, DispatchCorrection } from "../../../application/outbox";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";
import DispatchSnapshot from "./DispatchSnapshot.vue";
import RemovedAttachments from "./RemovedAttachments.vue";

const props = defineProps<{
  receipt: Dispatch;
  corrections: readonly DispatchCorrection[];
}>();
const t = useMessages().outbox.dispatch;
const facts = computed(() => {
  const { sent_on, channel, recipient_label, message_ref, note, resend_of_id } =
    props.receipt.values;
  return [
    { label: t.date, value: sent_on },
    { label: t.channel, value: channel === undefined ? undefined : t.channels[channel] },
    { label: t.recipient, value: recipient_label },
    { label: t.reference, value: message_ref },
    { label: t.comment, value: note },
    { label: t.resendMarker, value: resend_of_id },
  ].filter(({ value }) => value !== undefined);
});
const versions = computed(() => {
  const { text_de, text_en } = props.receipt.values;
  return [
    { language: "de" as const, text: text_de },
    { language: "en" as const, text: text_en },
  ].flatMap(({ language, text }) => (text === undefined ? [] : [{ language, text }]));
});
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-3">
    <p class="wm:text-sm wm:text-muted">{{ t.scopeNote }}</p>
    <dl class="wm:grid wm:grid-cols-[auto_1fr] wm:gap-x-3 wm:gap-y-1 wm:text-sm">
      <template v-for="fact in facts" :key="fact.label">
        <dt class="wm:font-medium">{{ fact.label }}</dt>
        <dd class="wm:whitespace-pre-wrap wm:wrap-anywhere">{{ fact.value }}</dd>
      </template>
    </dl>
    <section class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.frozen">
      <h5 class="wm:text-sm wm:font-semibold">{{ t.frozen }}</h5>
      <DispatchSnapshot
        :text="receipt.values.text"
        :versions="versions"
        :attachments="receipt.values.attachment_paths ?? []"
      />
      <RemovedAttachments :count="receipt.frontmatter['removed_attachment_count']" />
    </section>
    <section
      v-if="corrections.length > 0"
      class="wm:flex wm:flex-col wm:gap-1"
      :aria-label="t.corrections"
    >
      <h5 class="wm:text-sm wm:font-semibold">{{ t.corrections }}</h5>
      <ul class="wm:flex wm:flex-col wm:gap-2">
        <li
          v-for="correction in corrections"
          :key="correction.path"
          class="wm:flex wm:flex-col wm:gap-1 wm:text-sm"
          data-testid="outbox-dispatch-correction-entry"
        >
          <p class="wm:whitespace-pre-wrap">
            {{ correction.values.corrected_on }} · {{ correction.values.remark }}
          </p>
          <OpenNoteButton
            :path="correction.path"
            :name="correction.values.title ?? correction.fileName"
          />
        </li>
      </ul>
    </section>
  </div>
</template>

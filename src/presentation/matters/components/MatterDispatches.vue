<script setup lang="ts">
import type { Matter } from "../../../application/matters";
import {
  dispatchCorrectionList,
  dispatchCorrectionListChanges,
  escalationAssignmentList,
  escalationAssignmentListChanges,
  type Dispatch,
} from "../../../application/outbox";
import { validateEscalationAssignment } from "../../../domain/outbox";
import { OpenNoteButton } from "../../notes";
import { useMessages, useStream } from "../../shell";

const props = defineProps<{ entries: readonly Dispatch[]; matter: Matter }>();
const messages = useMessages();
const t = messages.outbox.dispatch;
const communicatedDue = messages.week.escalation.communicatedDue;
const corrections = useStream(dispatchCorrectionList, dispatchCorrectionListChanges);
const assignments = useStream(escalationAssignmentList, escalationAssignmentListChanges);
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
const replyDeadlines = (receipt: Dispatch) => {
  const { id, values } = props.matter;
  const sentOn = receipt.values.sent_on;
  if (id === undefined || receipt.id === undefined || sentOn === undefined) return [];
  return assignments.value.records.filter(
    ({ editable, values: assignment }) =>
      editable &&
      assignment.matter_id === id &&
      assignment.dispatch_id === receipt.id &&
      assignment.community_id === values.community_id &&
      assignment.response_due_on !== undefined &&
      validateEscalationAssignment(
        {
          stage: assignment.stage ?? "",
          responseDueOn: assignment.response_due_on,
        },
        sentOn,
      ).length === 0,
  );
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
          <p
            v-for="assignment in replyDeadlines(entry)"
            :key="assignment.path"
            class="wm:text-xs wm:text-muted"
            data-testid="matter-dispatch-reply-due"
          >
            {{ communicatedDue }} · {{ assignment.values.response_due_on }}
          </p>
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

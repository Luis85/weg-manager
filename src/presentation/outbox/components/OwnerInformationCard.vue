<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, shallowRef, useTemplateRef, watch } from "vue";
import type { AppError } from "../../../application/errors";
import {
  copyOwnerInformation,
  openOwnerInformationAttachment,
  readOwnerInformation,
  reviewOwnerInformation,
  type Dispatch,
  type OwnerInformation,
  type OwnerInformationPreview,
} from "../../../application/outbox";
import { canReviewOwnerInformation, ownerInformationContent } from "../../../domain/outbox";
import { OpenNoteButton } from "../../notes";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../../shell";
import type { DispatchIntent } from "../dispatch-intent";
import OutboxDispatchActions from "./OutboxDispatchActions.vue";
import OwnerInformationReview from "./OwnerInformationReview.vue";
import RemovedAttachments from "./RemovedAttachments.vue";

type Language = "de" | "en";
const props = defineProps<{ draft: OwnerInformation; community: string }>();
const emit = defineEmits<{ edit: [draft: OwnerInformation]; dispatch: [intent: DispatchIntent] }>();
const t = useMessages().outbox;
const root = useTemplateRef<HTMLLIElement>("root");
const read = useQuery(readOwnerInformation);
const approve = useCommand(reviewOwnerInformation);
const copyText = useCommand(copyOwnerInformation);
const original = useCommand(openOwnerInformationAttachment);
const shown = shallowRef<{ row: OwnerInformation; preview: OwnerInformationPreview }>();
const copied = shallowRef<Language>();
const states = { read, review: approve, copy: copyText, original };
const last = shallowRef<keyof typeof states>("read");
const message = computed(() => states[last.value].message.value);
const busy = computed(() => Object.values(states).some((command) => command.pending.value));
const title = computed(() => props.draft.values.title ?? props.draft.fileName);
const approved = computed(() => {
  const current = shown.value?.preview.approvals;
  return current?.de === true && current.en;
});

const focusOpen = () => {
  void nextTick(() =>
    root.value
      ?.querySelector<HTMLElement>("[data-testid=outbox-owner-open], [data-testid=open-note]")
      ?.focus(),
  );
};
const needsReload = (error: AppError) => error._tag === "InvalidOwnerInformationError";
const resetReview = () => {
  shown.value = undefined;
  copied.value = undefined;
};
watch(
  () => [props.draft.editable, ownerInformationContent(props.draft.values)] as const,
  ([editable, current]) => {
    if (shown.value === undefined) return;
    if (editable && JSON.stringify(current) === JSON.stringify(shown.value.preview.content)) return;
    const focused = root.value?.contains(root.value.ownerDocument.activeElement);
    resetReview();
    if (focused === true) focusOpen();
  },
);

const toggle = async () => {
  if (busy.value) return;
  if (shown.value !== undefined) return resetReview();
  last.value = "read";
  const row = props.draft;
  const outcome = await read.run(row);
  if (outcome._tag === "success") shown.value = { row, preview: outcome.value };
};
const edit = () => {
  if (busy.value) return;
  resetReview();
  emit("edit", props.draft);
};
const review = async (language: Language) => {
  const selected = shown.value;
  if (selected === undefined || busy.value || selected.preview.approvals[language]) return;
  if (!canReviewOwnerInformation(selected.preview.content)) return;
  last.value = "review";
  const outcome = await approve.run(selected.row, language, selected.preview);
  if (outcome._tag === "success") shown.value = { ...selected, preview: outcome.value };
  if (outcome._tag === "failure" && needsReload(outcome.error)) {
    resetReview();
    focusOpen();
  }
};
const copy = async (language: Language) => {
  const selected = shown.value;
  if (selected === undefined || busy.value) return;
  if (!selected.preview.approvals.de || !selected.preview.approvals.en) return;
  last.value = "copy";
  copied.value = undefined;
  const outcome = await copyText.run(selected.row, language, selected.preview);
  if (outcome._tag === "success") copied.value = language;
  if (outcome._tag === "failure" && needsReload(outcome.error)) {
    resetReview();
    focusOpen();
  }
};
const open = async (path: string) => {
  const selected = shown.value;
  if (selected === undefined || busy.value) return;
  last.value = "original";
  const outcome = await original.run(selected.row, path, selected.preview);
  if (outcome._tag === "failure" && needsReload(outcome.error)) {
    resetReview();
    focusOpen();
  }
};
const dispatch = (resend: Dispatch | undefined, trigger: HTMLElement) => {
  const selected = shown.value;
  if (selected === undefined || !approved.value || busy.value) return;
  emit("dispatch", {
    kind: "owner-information",
    source: selected.row,
    preview: selected.preview,
    resend,
    trigger,
  });
};
</script>

<template>
  <li
    ref="root"
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="outbox-owner-draft"
  >
    <div class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-3">
      <div>
        <h4 tabindex="-1" data-focus="name" class="wm:text-sm wm:font-semibold wm:wrap-anywhere">
          {{ title }}
        </h4>
        <p class="wm:text-sm wm:text-muted">{{ community }}</p>
      </div>
      <div v-if="draft.editable" class="wm:flex wm:flex-wrap wm:gap-2">
        <UButton
          type="button"
          size="sm"
          color="neutral"
          variant="outline"
          :label="shown === undefined ? t.read : t.hide"
          :aria-expanded="shown !== undefined"
          :aria-disabled="busy ? 'true' : undefined"
          data-testid="outbox-owner-open"
          @click="toggle"
        />
        <UButton
          type="button"
          size="sm"
          color="neutral"
          variant="outline"
          :label="t.owner.edit"
          :aria-disabled="busy ? 'true' : undefined"
          data-focus="edit"
          data-testid="outbox-owner-edit"
          @click="edit"
        />
      </div>
      <p v-else class="wm:text-sm wm:text-warning">{{ t.readOnly }}</p>
    </div>
    <RemovedAttachments :count="draft.frontmatter['removed_attachment_count']" />
    <ErrorNotice v-if="message" :message="message" />
    <OwnerInformationReview
      v-if="shown"
      :preview="shown.preview"
      :busy="busy"
      :copied="copied"
      @review="review"
      @copy="copy"
      @open="open"
    />
    <OutboxDispatchActions
      v-if="shown && approved"
      kind="owner-information"
      :source-id="shown.row.id"
      :community-id="shown.row.values.community_id"
      :busy="busy"
      @begin="dispatch"
    />
    <OpenNoteButton :path="draft.path" :name="title" />
  </li>
</template>

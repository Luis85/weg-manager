<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import { sourceCapture, sourceCaptureChanges, type Matter } from "../../../application/matters";
import {
  dispatchList,
  dispatchListChanges,
  escalationDecisionList,
  escalationDecisionListChanges,
} from "../../../application/outbox";
import { useHistoryList } from "../use-history";
import { AreaHint, useMessages, useNavigate, useStream, type AreaHintHandle } from "../../shell";
import type { ReactionKind } from "../../../domain/matters";
import type { RetentionIntent, RetentionTarget } from "../private-content";
import type { ReactionIntent } from "../reaction-intent";
import CalendarExportAction from "./CalendarExportAction.vue";
import DueChangeForm from "./DueChangeForm.vue";
import HistoryEntryForm from "./HistoryEntryForm.vue";
import HistoryList from "./HistoryList.vue";
import MatterDispatches from "./MatterDispatches.vue";
import MatterEscalationDecisions from "./MatterEscalationDecisions.vue";
import MatterOutputAction from "./MatterOutputAction.vue";
import MatterSources from "./MatterSources.vue";
import MatterTodos from "./MatterTodos.vue";
import MergeForm from "./MergeForm.vue";
import PrivateContentDialog from "./PrivateContentDialog.vue";
import ReactionAction from "./ReactionAction.vue";
import ReactionDialog from "./ReactionDialog.vue";
import SourceForm from "./SourceForm.vue";
import SplitForm from "./SplitForm.vue";
import StatusChangeForm from "./StatusChangeForm.vue";

/**
 * A matter's history under its card (PBI-08, PBI-12): the entries, a form to add one and a form
 * to change the status with its reason, at most one form open. The history is read from the note
 * when it opens, after each write and whenever the note changes.
 */
const props = defineProps<{
  matter: Matter;
  today: string;
  contacts: readonly { readonly value: string; readonly label: string }[];
  contactNames: ReadonlyMap<string, string>;
  matters: readonly Matter[];
  numbers: ReadonlyMap<string, string>;
}>();

const messages = useMessages();
const catalog = messages.matters;
const navigate = useNavigate();
const t = catalog.history;
const sources = catalog.sources;
const { history, reload, lines, corrected } = useHistoryList(() => props.matter);
const matterId = props.matter.id ?? "";
const capture = useStream(sourceCapture(matterId), sourceCaptureChanges(matterId));
const dispatches = useStream(dispatchList, dispatchListChanges);
const receipts = computed(() => {
  const { id, values } = props.matter;
  if (id === undefined || values.community_id === undefined) return [];
  return dispatches.value.records
    .filter(
      (receipt) =>
        receipt.editable &&
        receipt.values.community_id === values.community_id &&
        receipt.values.matter_ids?.includes(id),
    )
    .toSorted((first, second) =>
      (second.values.sent_on ?? "").localeCompare(first.values.sent_on ?? ""),
    );
});
const decisions = useStream(escalationDecisionList, escalationDecisionListChanges);
const escalationHistory = computed(() => {
  const { id, values } = props.matter;
  if (id === undefined || values.community_id === undefined) return [];
  return decisions.value.records
    .filter(
      (entry) =>
        entry.editable &&
        entry.values.matter_id === id &&
        entry.values.community_id === values.community_id &&
        entry.values.action !== undefined,
    )
    .toSorted((first, second) =>
      (second.values.recorded_at ?? "").localeCompare(first.values.recorded_at ?? ""),
    );
});
const empty = computed(
  () =>
    lines.value.length === 0 && receipts.value.length === 0 && escalationHistory.value.length === 0,
);
const open = shallowRef<Form | undefined>();
const historyLoading = computed(() => history.pending.value && lines.value.length === 0);
const actionsVisible = computed(() => open.value === undefined && props.matter.editable);
const calendarId = computed(() =>
  props.matter.values.due_on || props.matter.values.follow_up_on ? props.matter.id : undefined,
);
const sourceFormShown = computed(() => open.value === "source" || capture.value !== undefined);
const reaction = shallowRef<ReactionIntent>();
const retention = shallowRef<RetentionIntent>();
const notice = shallowRef<{ text: string; id?: string }>();
const heading = useTemplateRef<HTMLElement>("heading");
const areaHint = useTemplateRef<AreaHintHandle>("areaHint");
watch(capture, async (current, previous) => {
  if (current !== undefined || previous === undefined) return;
  const fallback = heading.value;
  if (fallback === null) return;
  const panel = fallback.parentElement?.querySelector("[data-testid=source-capture-recovery]");
  const doc = fallback.ownerDocument;
  if (!panel?.contains(doc.activeElement)) return;
  await nextTick();
  // A finished command removes the panel. Keep focus if the user moved it elsewhere meanwhile.
  if (fallback.isConnected && (doc.activeElement === doc.body || panel.contains(doc.activeElement)))
    fallback.focus();
});
onMounted(() => void reload());
watch(
  () => props.matter.frontmatter,
  () => void reload(),
);
type Form = "entry" | "status" | "due" | "source" | "split" | "merge";
const startForm = (form: Form) => {
  areaHint.value?.markUsed();
  open.value = form;
};
/** Whether the matter is closed by a split or a merge: it is then only history. */
const closed = () =>
  props.matter.values.split_into_ids !== undefined ||
  props.matter.values.merged_into_id !== undefined;
/** The buttons that open a form; a split or merged matter is not split or merged again. */
const actions = computed(() => {
  const all: { form: Form; id: string; label: string; icon?: string }[] = [
    { form: "entry", id: "history-add", label: t.add, icon: "i-lucide-plus" },
    { form: "status", id: "status-change", label: t.change },
    { form: "due", id: "due-change", label: t.changeDue },
    { form: "source", id: "source-add", label: sources.add, icon: "i-lucide-paperclip" },
    { form: "split", id: "split-start", label: t.split },
    { form: "merge", id: "merge-start", label: t.merge },
  ];
  return all.filter(({ form }) => {
    if (form === "source") return capture.value === undefined;
    return !closed() || (form !== "split" && form !== "merge");
  });
});
/** The open form and its props, or `undefined` while none is open. */
const opened = computed(() => {
  const { matter, today, contacts, matters, numbers } = props;
  const forms = {
    entry: { component: HistoryEntryForm, props: { matter, lines: lines.value, contacts } },
    status: { component: StatusChangeForm, props: { matter, today } },
    due: { component: DueChangeForm, props: { matter } },
    split: { component: SplitForm, props: { matter, contacts } },
    merge: { component: MergeForm, props: { matter, matters, numbers } },
  } as const;
  return open.value === undefined || open.value === "source" ? undefined : forms[open.value];
});
const done = () => {
  open.value = undefined;
  void reload();
};
const sourceDone = () => {
  if (open.value === "source") done();
};
const openMatterView = (name: "offer-comparison" | "invoice-balance") => {
  const { id } = props.matter;
  if (id !== undefined) navigate({ name, matterId: id });
};
const recorded = (kind: ReactionKind) => {
  notice.value = {
    text: kind === "fulfilment" ? catalog.reactions.fulfilled : catalog.reactions.saved,
  };
  done();
};
const savedRetention = (target: RetentionTarget, decision: "retain" | "remove") => {
  notice.value = { text: catalog.privateContent.saved, id: "retention-saved" };
  if (target.kind === "history-text" && decision === "remove") void reload();
};
</script>

<template>
  <section
    class="wm:flex wm:w-full wm:flex-col wm:gap-2"
    :aria-label="t.title"
    data-testid="matter-history"
  >
    <h4 ref="heading" tabindex="-1" class="wm:text-sm wm:font-semibold">{{ t.title }}</h4>
    <AreaHint ref="areaHint" area="matter" :focus-after-dismiss="heading" />
    <p v-if="historyLoading" role="status" class="wm:text-sm wm:text-muted">
      {{ t.loading }}
    </p>
    <p v-else-if="empty" class="wm:text-sm wm:text-muted" data-testid="history-empty">
      {{ t.empty }}
    </p>
    <HistoryList
      v-else-if="lines.length > 0"
      :matter="matter"
      :lines="lines"
      :corrected="corrected"
      :contact-names="contactNames"
      :numbers="numbers"
      @retention-review="retention = $event"
    />
    <MatterDispatches :entries="receipts" :matter="matter" />
    <MatterEscalationDecisions :entries="escalationHistory" />
    <MatterTodos :matter="matter" />
    <MatterSources :matter="matter" @retention-review="retention = $event" />
    <div role="status" class="wm:contents">
      <p v-if="notice" class="wm:text-sm" :data-testid="notice.id">
        {{ notice.text }}
      </p>
    </div>
    <div v-if="actionsVisible" class="wm:flex wm:flex-wrap wm:gap-2">
      <ReactionAction :matter="matter" @open="reaction = $event" />
      <MatterOutputAction :matter-id="matter.id" />
      <CalendarExportAction
        v-if="calendarId"
        :record-id="calendarId"
        test-id="matter-calendar-open"
      />
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="catalog.offers.open"
        data-testid="matter-offers-open"
        @click="openMatterView('offer-comparison')"
      />
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="messages.finance.open"
        data-testid="matter-invoice-balance-open"
        @click="openMatterView('invoice-balance')"
      />
      <UButton
        v-for="action in actions"
        :key="action.form"
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        class="wm:@max-[480px]:min-h-[44px] wm:@max-[480px]:min-w-[44px]"
        :icon="action.icon"
        :label="action.label"
        :data-testid="action.id"
        @click="startForm(action.form)"
      />
    </div>
    <component
      :is="opened.component"
      v-if="opened !== undefined"
      v-bind="opened.props"
      @done="done"
      @cancel="open = undefined"
    />
    <SourceForm
      v-if="sourceFormShown"
      :matter="matter"
      :today="today"
      :recovery="capture"
      @done="sourceDone"
      @cancel="open = undefined"
    />
    <ReactionDialog :intent="reaction" :today="today" :fallback="heading" @saved="recorded" />
    <PrivateContentDialog
      :intent="retention"
      :fallback="heading"
      @saved="savedRetention"
      @close="retention = undefined"
    />
  </section>
</template>

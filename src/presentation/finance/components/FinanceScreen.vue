<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import {
  invoiceLedgerChanges,
  invoiceLedgerRevision,
  readInvoiceLedger,
  type InvoiceLedger,
} from "../../../application/finance";
import { ErrorNotice, useAppEvents, useMessages, useQuery, useRoute, useStream } from "../../shell";
import type { EntryAction } from "../form-fields";
import FinanceEditor from "./FinanceEditor.vue";
import PostingCard from "./PostingCard.vue";

const t = useMessages().finance;
const route = useRoute();
const anchor = computed(() =>
  route.value.name === "invoice-balance" ? route.value.matterId : undefined,
);
const revision = useStream(invoiceLedgerRevision, invoiceLedgerChanges);
const query = useQuery(readInvoiceLedger);
const ledger = shallowRef<InvoiceLedger>();
const editor = shallowRef<{ action: EntryAction; ledger: InvoiceLedger }>();
const heading = useTemplateRef<HTMLHeadingElement>("heading");
let trigger: HTMLElement | null = null;
const load = async () => {
  const id = anchor.value;
  if (id === undefined) return;
  const result = await query.run(id);
  if (result._tag === "success") {
    if (editor.value && editor.value.ledger.communityId !== result.value.communityId)
      editor.value = undefined;
    ledger.value = result.value;
  }
  if (result._tag === "failure") {
    ledger.value = undefined;
    if (result.error._tag === "InvalidInvoiceLedgerError" && result.error.reason === "scope")
      editor.value = undefined;
  }
};
watch(anchor, () => {
  editor.value = undefined;
  ledger.value = undefined;
});
watch([anchor, revision], () => void load(), { immediate: true });
useAppEvents((event) => {
  if (event._tag !== "FileModified") return;
  if (ledger.value?.watchedPaths.includes(event.path)) void load();
});
onMounted(() => heading.value?.focus());
const canAdd = computed(() =>
  Boolean(ledger.value?.suppliers.length && ledger.value.sources.length),
);
const addBlocked = computed(() => !canAdd.value || editor.value !== undefined);
const start = (action: EntryAction, event: MouseEvent) => {
  if (editor.value || !ledger.value) return;
  trigger = event.currentTarget as HTMLElement | null;
  editor.value = { action, ledger: ledger.value };
};
const add = (event: MouseEvent) => {
  if (canAdd.value) start({ kind: "posting" }, event);
};
const close = () => {
  editor.value = undefined;
  const target = trigger;
  trigger = null;
  void nextTick(() => (target?.isConnected ? target : heading.value)?.focus());
};
const done = () => {
  close();
  void load();
};
</script>
<template>
  <section class="wm:flex wm:min-w-0 wm:flex-col wm:gap-4" data-testid="invoice-balance-screen">
    <header>
      <h2 ref="heading" tabindex="-1" class="wm:text-lg wm:font-semibold">{{ t.title }}</h2>
      <p v-if="ledger" class="wm:text-sm wm:wrap-anywhere">{{ ledger.matterLabel }}</p>
    </header>
    <p v-if="query.pending.value" role="status" class="wm:text-sm wm:text-muted">{{ t.loading }}</p>
    <div v-if="query.message.value">
      <ErrorNotice :message="query.message.value" />
      <UButton
        type="button"
        class="wm:self-start"
        :label="t.retry"
        variant="outline"
        @click="load"
      />
    </div>
    <FinanceEditor
      v-if="editor"
      :ledger="editor.ledger"
      :action="editor.action"
      @done="done"
      @cancel="close"
    />
    <template v-if="ledger">
      <UButton
        type="button"
        class="wm:self-start"
        :label="t.add"
        :aria-disabled="addBlocked"
        data-testid="finance-add-posting"
        @click="add"
      />
      <p v-if="!canAdd" class="wm:text-sm wm:text-muted">{{ t.needChoices }}</p>
      <p
        v-if="!ledger.postings.length"
        data-testid="finance-empty"
        class="wm:text-sm wm:text-muted"
      >
        {{ t.empty }}
      </p>

      <PostingCard
        v-for="posting in ledger.postings"
        :key="posting.path"
        :ledger="ledger"
        :posting="posting"
        :refreshing="query.pending.value"
        :editing="Boolean(editor)"
        @start="start"
      />
    </template>
  </section>
</template>

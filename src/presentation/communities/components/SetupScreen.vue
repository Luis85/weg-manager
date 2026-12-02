<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef, watch } from "vue";
import { communityList, communityListChanges } from "../../../application/communities";
import {
  isInFolder,
  rebuildNoteIndex,
  recordFolder,
  unindexedChanges,
  unindexedSnapshot,
} from "../../../application/notes";
import { describeError } from "../../../application/user-messages";
import { communityType, selectableIds } from "../../../domain/communities";
import { clashKey } from "../../../domain/notes";
import {
  ErrorNotice,
  useCommand,
  useMessages,
  useNavigate,
  useSettings,
  useStream,
} from "../../shell";
import { emptySetupInput, useSetupDraft } from "../use-setup-draft";
import SetupFields from "./SetupFields.vue";
import SetupProgress from "./SetupProgress.vue";
import SetupReview from "./SetupReview.vue";
import SetupRows from "./SetupRows.vue";
import SetupVaultNotice from "./SetupVaultNotice.vue";

const messages = useMessages();
const t = messages.communities.setup;
const settings = useSettings();
const navigate = useNavigate();
const communities = useStream(communityList, communityListChanges);
const unindexed = useStream(unindexedSnapshot, unindexedChanges);
const rebuild = useCommand(() => rebuildNoteIndex);
const {
  draft,
  created,
  createdKeys,
  remaining,
  editing,
  reviewingRows,
  pending,
  creating,
  notice,
  invalidField,
  changeInput,
  edit,
  remove,
  back,
  returnToEntry,
  submit,
  confirm,
} = useSetupDraft();
const root = useTemplateRef<HTMLElement>("root");
const heading = useTemplateRef<HTMLElement>("heading");
const continued = shallowRef(false);
const ready = computed(() => communities.value.ready && communities.value.failure === undefined);
const failure = computed(() => {
  const reason = communities.value.failure;
  return reason === undefined ? undefined : describeError(reason, messages);
});
const ids = computed(() => selectableIds(communities.value.records));
const hasDraft = computed(() => draft.value.rows.length > 0 || !emptySetupInput(draft.value.input));
const hasOtherCommunity = computed(() => {
  const installed = new Set(created.value.map(({ id }) => id));
  return ids.value.some((id) => !installed.has(id));
});
watch(
  [ready, hasDraft, hasOtherCommunity],
  ([available, hasInput, existing]) => {
    if (available && existing && !hasInput) navigate({ name: "overview" });
  },
  { immediate: true },
);
const broken = computed(() => {
  if (ids.value.length > 0) return false;
  const folder = clashKey(recordFolder(settings.value.rootFolder, communityType));
  return (
    communities.value.records.length > 0 ||
    unindexed.value.notes.some(({ path }) => isInFolder(clashKey(path), folder))
  );
});
const issues = computed(() =>
  (draft.value.review?.issues ?? []).flatMap(({ key, issue }) =>
    key === draft.value.editing ? [issue] : [],
  ),
);
const others = computed(() => [
  ...communities.value.records.map(({ values }) => values),
  ...draft.value.rows
    .filter(({ key }) => key !== draft.value.editing && !createdKeys.value.has(key))
    .map(({ input }) => input),
]);
const mode = computed(() => {
  if (!editing.value) return "entry";
  return draft.value.step === "entry" ? "edit" : "details";
});
const stepLabel = computed(() => {
  if (reviewingRows.value) return t.reviewHeading;
  return editing.value ? t.detailsHeading : t.entryHeading;
});
const formKey = computed(
  () =>
    `${mode.value}-${draft.value.editing ?? draft.value.rows.length}-${draft.value.review?.fingerprint ?? ""}`,
);
const allowEmpty = computed(() => !editing.value && remaining.value.length > 0);
const showDraftEntries = computed(() => !editing.value && draft.value.rows.length > 0);
const showExisting = computed(() => hasOtherCommunity.value && hasDraft.value && !continued.value);
const reviewFolder = computed(() => draft.value.review?.folder ?? "");
const attention = computed(() => new Set(draft.value.review?.issues.map(({ key }) => key)));
const confirmFocus = () => {
  const field = invalidField.value;
  const selector =
    field === "color"
      ? "[data-testid=color-field] input:checked"
      : `[data-testid="setup-field-${field}"]`;
  const input = field === undefined ? undefined : root.value?.querySelector<HTMLElement>(selector);
  (input ?? heading.value)?.focus();
};
watch([reviewingRows, formKey, invalidField, ready], () => void nextTick(confirmFocus));
</script>

<template>
  <div
    ref="root"
    class="wm:mx-auto wm:flex wm:w-full wm:max-w-2xl wm:flex-col wm:gap-4 wm:p-4"
    data-testid="setup-screen"
  >
    <header class="wm:flex wm:flex-col wm:gap-1">
      <h2 class="wm:text-lg wm:font-semibold">{{ t.title }}</h2>
      <p class="wm:text-sm wm:text-muted">{{ t.intro }}</p>
    </header>
    <SetupProgress :reviewing="draft.step === 'review'" :blocked="pending" @back="returnToEntry" />
    <ErrorNotice v-if="failure" :message="failure" :handlers="{ retry: () => rebuild.run() }" />
    <p v-else-if="!ready" role="status" aria-busy="true" data-testid="setup-loading">
      {{ messages.communities.screen.loading }}
    </p>
    <template v-else>
      <SetupVaultNotice
        :broken="broken"
        :existing="showExisting"
        :has-indexed-issues="communities.records.length > 0"
        @continue="continued = true"
      />
      <ErrorNotice v-if="notice" :message="notice" />
      <h3
        ref="heading"
        tabindex="-1"
        class="wm:text-base wm:font-semibold"
        :data-testid="reviewingRows ? 'setup-review-heading' : 'setup-entry-heading'"
      >
        {{ stepLabel }}
      </h3>
      <SetupReview
        v-if="reviewingRows"
        :rows="draft.rows"
        :created="createdKeys"
        :remaining="remaining.length"
        :folder="reviewFolder"
        :pending="pending"
        :creating="creating"
        :attention="attention"
        @edit="edit"
        @back="back"
        @confirm="confirm"
      />
      <SetupFields
        v-else
        :key="formKey"
        :initial="draft.input"
        :mode="mode"
        :others="others"
        :issues="issues"
        :pending="pending"
        :allow-empty="allowEmpty"
        @input="changeInput"
        @submit="submit"
        @back="back"
      >
        <section v-if="showDraftEntries" class="wm:flex wm:flex-col wm:gap-2">
          <h4 class="wm:text-sm wm:font-semibold">{{ t.added }}</h4>
          <SetupRows
            :rows="draft.rows"
            :created="createdKeys"
            :pending="pending"
            :can-remove="true"
            @edit="edit"
            @remove="remove"
          />
        </section>
      </SetupFields>
    </template>
  </div>
</template>

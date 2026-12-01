<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, shallowRef, useTemplateRef, watch } from "vue";
import type { AppError } from "../../../application/errors";
import {
  copyMessageBundle,
  copyMessageBundleAttachments,
  messageBundleText,
  readBundleAttachmentDisclosure,
  type Dispatch,
  type MessageBundle,
} from "../../../application/outbox";
import { OpenNoteButton } from "../../notes";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../../shell";
import type { DispatchIntent } from "../dispatch-intent";
import BundleAttachmentSelection from "./BundleAttachmentSelection.vue";
import BundleReview from "./BundleReview.vue";
import OutboxCopyActions from "./OutboxCopyActions.vue";
import OutboxDispatchActions from "./OutboxDispatchActions.vue";
import RemovedAttachments from "./RemovedAttachments.vue";

const props = defineProps<{ bundle: MessageBundle; community: string; recipient: string }>();
const emit = defineEmits<{ dispatch: [intent: DispatchIntent] }>();
const t = useMessages().outbox;
const root = useTemplateRef<HTMLLIElement>("root");
const read = useQuery(messageBundleText);
const disclosure = useQuery(readBundleAttachmentDisclosure);
const messages = {
  text: useCommand(copyMessageBundle),
  attachments: useCommand(copyMessageBundleAttachments),
};
type CopyPart = keyof typeof messages;
type ReviewedBundle = {
  readonly bundle: MessageBundle;
  readonly community: string;
  readonly recipient: string;
  readonly text: string;
  readonly attachmentPaths: readonly string[];
};
const shown = shallowRef<ReviewedBundle>();
const picked = shallowRef<readonly string[]>([]);
const copied = shallowRef<CopyPart>();
const last = shallowRef<CopyPart>();
const busy = computed(
  () => read.pending.value || Object.values(messages).some((part) => part.pending.value),
);
const error = computed(() =>
  last.value === undefined ? read.message.value : messages[last.value].message.value,
);
const title = computed(() => props.bundle.values.title ?? props.bundle.fileName);
const attachments = computed(() => disclosure.value.value ?? []);
const selectedPaths = computed(() =>
  attachments.value
    .filter((item) => item.disclosure === undefined && picked.value.includes(item.path))
    .map(({ path }) => path),
);
const samePaths = (left: readonly string[], right: readonly string[] | undefined) =>
  JSON.stringify(left) === JSON.stringify(right ?? []);
const resetReview = () => {
  shown.value = undefined;
  picked.value = [];
  copied.value = undefined;
};
watch(
  () => props.bundle.values.attachment_paths,
  (paths) => {
    if (shown.value === undefined || samePaths(shown.value.attachmentPaths, paths)) return;
    const focused = root.value?.contains(root.value.ownerDocument.activeElement);
    resetReview();
    if (focused === true) void nextTick(() => focusOpen());
  },
);
const focusOpen = () =>
  root.value?.querySelector<HTMLElement>("[data-testid=outbox-bundle-open]")?.focus();
const readAttachments = async (loaded: ReviewedBundle, keep?: readonly string[]) => {
  if (loaded.attachmentPaths.length === 0) return;
  const result = await disclosure.run(loaded.bundle, loaded);
  if (shown.value !== loaded || result._tag !== "success") return;
  picked.value = result.value
    .filter(
      (item) => item.disclosure === undefined && (keep === undefined || keep.includes(item.path)),
    )
    .map(({ path }) => path);
};

const toggle = async () => {
  if (busy.value) return;
  copied.value = undefined;
  last.value = undefined;
  picked.value = [];
  if (shown.value !== undefined) {
    shown.value = undefined;
    return;
  }
  const { bundle, community, recipient } = props;
  const result = await read.run(bundle);
  if (
    result._tag === "success" &&
    samePaths(bundle.values.attachment_paths ?? [], props.bundle.values.attachment_paths)
  ) {
    const loaded = {
      text: result.value,
      attachmentPaths: bundle.values.attachment_paths ?? [],
      bundle,
      community,
      recipient,
    };
    shown.value = loaded;
    void readAttachments(loaded);
  }
};
const recover = async (
  part: CopyPart,
  failed: AppError,
  loaded: ReviewedBundle,
  paths: readonly string[],
) => {
  if (failed._tag !== "InvalidMessageBundleError") return;
  if (failed.reason === "stale") {
    resetReview();
    await nextTick();
    focusOpen();
  } else if (
    part === "attachments" &&
    (failed.reason === "attachment" || failed.reason === "disclosure")
  ) {
    void readAttachments(loaded, paths);
  }
};
const copy = async (part: CopyPart) => {
  const loaded = shown.value;
  if (loaded === undefined || busy.value) return;
  const paths = selectedPaths.value;
  if (part === "attachments" && paths.length === 0) return;
  copied.value = undefined;
  last.value = part;
  const result =
    part === "text"
      ? await messages.text.run(loaded.bundle, loaded)
      : await messages.attachments.run(loaded.bundle, loaded, paths);
  if (result._tag === "success" && shown.value === loaded) copied.value = part;
  if (result._tag === "failure") await recover(part, result.error, loaded, paths);
};
const dispatch = (resend: Dispatch | undefined, trigger: HTMLElement) => {
  const loaded = shown.value;
  if (loaded === undefined || busy.value) return;
  emit("dispatch", {
    kind: "message-bundle",
    source: loaded.bundle,
    preview: loaded,
    resend,
    trigger,
  });
};
</script>

<template>
  <li
    ref="root"
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="outbox-bundle"
  >
    <div class="wm:flex wm:flex-wrap wm:items-start wm:justify-between wm:gap-3">
      <div class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1">
        <h4 tabindex="-1" data-focus="name" class="wm:text-sm wm:font-semibold wm:wrap-anywhere">
          {{ title }}
        </h4>
        <p class="wm:text-sm wm:text-muted">{{ community }} · {{ recipient }}</p>
      </div>
      <UButton
        v-if="bundle.editable"
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="shown === undefined ? t.read : t.hide"
        :aria-expanded="shown !== undefined"
        :aria-disabled="busy ? 'true' : undefined"
        data-focus="edit"
        data-testid="outbox-bundle-open"
        @click="toggle"
      />
      <p v-else class="wm:text-sm wm:text-warning">{{ t.readOnly }}</p>
    </div>
    <RemovedAttachments :count="bundle.frontmatter['removed_attachment_count']" />
    <ErrorNotice v-if="error" :message="error" />
    <template v-if="shown">
      <BundleReview
        :text="shown.text"
        :attachment-paths="shown.attachmentPaths"
        :external-paths="selectedPaths"
        :checking="disclosure.pending.value"
        :community="shown.community"
        :recipient="shown.recipient"
        :language="shown.bundle.values.language ?? 'de'"
      />
      <BundleAttachmentSelection
        v-if="shown.attachmentPaths.length > 0"
        :choices="attachments"
        :selected="selectedPaths"
        :loading="disclosure.pending.value"
        :available="disclosure.value.value !== undefined"
        :message="disclosure.message.value"
        :busy="busy"
        @change="picked = $event"
      />
      <OutboxCopyActions
        :has-attachments="selectedPaths.length > 0"
        :busy="busy"
        :copied="copied"
        @copy="copy"
      />
      <OutboxDispatchActions
        kind="message-bundle"
        :source-id="shown.bundle.id"
        :community-id="shown.bundle.values.community_id"
        :busy="busy"
        @begin="dispatch"
      />
    </template>
    <OpenNoteButton :path="bundle.path" :name="title" />
  </li>
</template>

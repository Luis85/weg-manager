<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, shallowRef, useTemplateRef } from "vue";
import {
  copyMessageBundle,
  copyMessageBundleAttachments,
  messageBundleText,
  type Dispatch,
  type MessageBundle,
} from "../../../application/outbox";
import { OpenNoteButton } from "../../notes";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../../shell";
import type { DispatchIntent } from "../dispatch-intent";
import BundleReview from "./BundleReview.vue";
import OutboxCopyActions from "./OutboxCopyActions.vue";
import OutboxDispatchActions from "./OutboxDispatchActions.vue";

const props = defineProps<{ bundle: MessageBundle; community: string; recipient: string }>();
const emit = defineEmits<{ dispatch: [intent: DispatchIntent] }>();
const t = useMessages().outbox;
const root = useTemplateRef<HTMLLIElement>("root");
const read = useQuery(messageBundleText);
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
const copied = shallowRef<CopyPart>();
const last = shallowRef<CopyPart>();
const busy = computed(
  () => read.pending.value || Object.values(messages).some((part) => part.pending.value),
);
const error = computed(() =>
  last.value === undefined ? read.message.value : messages[last.value].message.value,
);
const title = computed(() => props.bundle.values.title ?? props.bundle.fileName);

const toggle = async () => {
  if (busy.value) return;
  copied.value = undefined;
  last.value = undefined;
  if (shown.value !== undefined) {
    shown.value = undefined;
    return;
  }
  const { bundle, community, recipient } = props;
  const result = await read.run(bundle);
  if (result._tag === "success") {
    shown.value = {
      text: result.value,
      attachmentPaths: bundle.values.attachment_paths ?? [],
      bundle,
      community,
      recipient,
    };
  }
};
const copy = async (part: CopyPart) => {
  const loaded = shown.value;
  if (loaded === undefined || busy.value) return;
  copied.value = undefined;
  last.value = part;
  const result = await messages[part].run(loaded.bundle, loaded);
  if (result._tag === "success") {
    copied.value = part;
  }
  if (
    result._tag === "failure" &&
    result.error._tag === "InvalidMessageBundleError" &&
    result.error.reason === "stale"
  ) {
    shown.value = undefined;
    await nextTick();
    root.value?.querySelector<HTMLElement>("[data-testid=outbox-bundle-open]")?.focus();
  }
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
    <ErrorNotice v-if="error" :message="error" />
    <template v-if="shown">
      <BundleReview
        :text="shown.text"
        :attachment-paths="shown.attachmentPaths"
        :community="shown.community"
        :recipient="shown.recipient"
        :language="shown.bundle.values.language ?? 'de'"
      />
      <OutboxCopyActions
        :has-attachments="shown.attachmentPaths.length > 0"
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

<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { useForm } from "@tanstack/vue-form";
import { computed, nextTick, onScopeDispose, shallowRef, useId, useTemplateRef } from "vue";
import {
  MAX_CLASSIC_ZIP_SIZE,
  previewWorkspaceRestore,
  restoreWorkspaceBackup,
  type WorkspaceRestorePreview,
} from "../../../application/notes";
import type { UserMessage } from "../../../application/shell";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../../shell";
import WorkspaceRestoreContents from "./WorkspaceRestoreContents.vue";

const messages = useMessages().notes;
const t = messages.restore;
const titleId = useId();
const pickerId = useId();
const hintId = useId();
const reviewSection = useTemplateRef<HTMLElement>("reviewSection");
const done = useTemplateRef<HTMLElement>("done");
const preview = useQuery(previewWorkspaceRestore);
const restore = useCommand(restoreWorkspaceBackup);
const file = shallowRef<File>();
const review = shallowRef<{
  readonly bytes: Uint8Array;
  readonly options: WorkspaceRestorePreview;
}>();
const restored = shallowRef<number>();
const notice = shallowRef<UserMessage>();
const reading = shallowRef(false);
const pending = computed(() => restore.pending.value);
const busy = computed(() => reading.value || pending.value);
const canInspect = computed(() => file.value !== undefined && !busy.value);
let revision = 0;
onScopeDispose(() => {
  revision += 1;
});

const form = useForm({
  defaultValues: { confirmed: false },
  onSubmit: async ({ value }) => {
    const shown = review.value;
    if (shown === undefined || busy.value || !value.confirmed) return;
    notice.value = undefined;
    const result = await restore.run(shown.bytes, shown.options, value.confirmed);
    review.value = undefined;
    form.reset();
    if (result._tag === "failure") notice.value = result.message;
    if (result._tag !== "success") return;
    restored.value = result.value.restored;
    await nextTick();
    done.value?.focus();
  },
});
const confirmed = form.useSelector((state) => state.values.confirmed);
const canApply = computed(() => confirmed.value && !busy.value);
const confirmation = computed(() =>
  (review.value?.options.missing.length ?? 0) > 0 ? t.confirmIncomplete : t.confirm,
);

const reset = () => {
  revision += 1;
  review.value = undefined;
  restored.value = undefined;
  notice.value = undefined;
  form.reset();
  return revision;
};
const pick = (picked: File | undefined) => {
  if (pending.value) return;
  reset();
  reading.value = false;
  file.value = picked;
};

const bytesOf = async (picked: File): Promise<Uint8Array | undefined> => {
  if (picked.size >= MAX_CLASSIC_ZIP_SIZE) return undefined;
  try {
    return new Uint8Array(await picked.arrayBuffer());
  } catch {
    return undefined;
  }
};

const inspect = async () => {
  const picked = file.value;
  if (!canInspect.value || picked === undefined) return;
  const current = reset();
  reading.value = true;
  const bytes = await bytesOf(picked);
  if (current !== revision) return;
  if (bytes === undefined) {
    reading.value = false;
    const { title, detail } = messages.errors.workspaceRestore;
    notice.value = { severity: "warning", title, detail: detail.archive };
    return;
  }
  const result = await preview.run(bytes);
  if (current !== revision) return;
  reading.value = false;
  if (result._tag === "failure") notice.value = result.message;
  if (result._tag !== "success") return;
  review.value = { bytes, options: result.value };
  await nextTick();
  reviewSection.value?.focus();
};

const apply = () => {
  if (canApply.value) void form.handleSubmit();
};
</script>

<template>
  <section
    :aria-labelledby="titleId"
    class="wm:flex wm:flex-col wm:gap-3 wm:border-t wm:border-default wm:pt-4"
  >
    <h3 :id="titleId" class="wm:text-base wm:font-semibold">{{ t.title }}</h3>
    <p :id="hintId" class="wm:text-sm wm:text-muted">{{ t.targetHint }}</p>
    <form class="wm:flex wm:flex-col wm:gap-3" novalidate @submit.prevent="apply">
      <div class="wm:flex wm:flex-col wm:gap-1">
        <label :for="pickerId" class="wm:text-sm wm:font-medium">{{ t.chooseFile }}</label>
        <input
          :id="pickerId"
          type="file"
          accept=".zip,application/zip"
          :aria-describedby="hintId"
          :disabled="pending"
          class="wm:text-sm"
          data-testid="workspace-restore-file"
          @change="pick(($event.target as HTMLInputElement).files?.[0])"
        />
      </div>
      <UButton
        type="button"
        variant="outline"
        color="neutral"
        class="wm:self-start"
        :label="t.preview"
        :aria-disabled="canInspect ? undefined : 'true'"
        data-testid="workspace-restore-preview"
        @click="inspect"
      />
      <p v-if="reading" role="status" class="wm:text-sm">{{ t.reading }}</p>
      <ErrorNotice v-if="notice" :message="notice" />
      <div v-if="review" ref="reviewSection" tabindex="-1" class="wm:flex wm:flex-col wm:gap-3">
        <WorkspaceRestoreContents :preview="review.options" />
        <form.Field name="confirmed">
          <template #default="{ field }">
            <label class="wm:flex wm:items-start wm:gap-2 wm:text-sm">
              <input
                type="checkbox"
                :checked="field.state.value"
                :disabled="pending"
                data-testid="workspace-restore-confirm"
                @change="field.handleChange(($event.target as HTMLInputElement).checked)"
                @blur="field.handleBlur"
              />
              {{ confirmation }}
            </label>
          </template>
        </form.Field>
        <UButton
          type="submit"
          class="wm:self-start"
          :label="t.apply"
          :aria-disabled="canApply ? undefined : 'true'"
          :aria-busy="pending ? 'true' : undefined"
          data-testid="workspace-restore-apply"
        />
      </div>
      <p v-if="pending" role="status" class="wm:text-sm">{{ t.applying }}</p>
    </form>
    <p
      v-if="restored !== undefined"
      ref="done"
      tabindex="-1"
      role="status"
      class="wm:text-sm"
      data-testid="workspace-restore-done"
    >
      {{ t.done(restored) }}
    </p>
  </section>
</template>

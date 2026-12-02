<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef } from "vue";
import { readWorkspaceBackup, saveWorkspaceBackup } from "../../../application/notes";
import { ErrorNotice, useCommand, useMessages, useQuery } from "../../shell";
import WorkspaceBackupContents from "./WorkspaceBackupContents.vue";
import WorkspaceRestore from "./WorkspaceRestore.vue";

const t = useMessages().notes.backup;
const preview = useQuery(() => readWorkspaceBackup);
const save = useCommand(saveWorkspaceBackup);
const busy = computed(() => preview.pending.value || save.pending.value);
const scope = computed(() => preview.value.value);
const hasFiles = computed(() => (scope.value?.files.length ?? 0) > 0);
const saveLabel = computed(() =>
  (scope.value?.missing.length ?? 0) > 0 ? t.saveIncomplete : t.save,
);
const saved = shallowRef<string>();
const last = shallowRef<"preview" | "save">("preview");
const changed = shallowRef(false);
const notice = computed(() =>
  last.value === "preview" ? preview.message.value : save.message.value,
);

const load = async () => {
  if (busy.value) return;
  last.value = "preview";
  changed.value = false;
  saved.value = undefined;
  await preview.run();
};

const create = async () => {
  const selection = scope.value;
  if (busy.value || changed.value || selection === undefined || selection.files.length === 0)
    return;
  last.value = "save";
  saved.value = undefined;
  const result = await save.run(selection);
  if (result._tag === "success") saved.value = result.value.path;
  if (result._tag === "failure" && result.error._tag === "WorkspaceBackupChangedError")
    changed.value = true;
};
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-4" data-testid="backup-screen">
    <header class="wm:flex wm:flex-col wm:gap-1">
      <h2 class="wm:text-lg wm:font-semibold">{{ t.title }}</h2>
      <p class="wm:text-sm wm:text-muted">{{ t.intro }}</p>
      <p class="wm:text-sm wm:text-muted">{{ t.scope }}</p>
    </header>
    <div>
      <UButton
        type="button"
        variant="outline"
        color="neutral"
        :label="t.preview"
        :aria-disabled="busy ? 'true' : undefined"
        data-testid="workspace-backup-preview"
        @click="load"
      />
    </div>
    <p v-if="preview.pending.value" role="status" class="wm:text-sm">{{ t.loading }}</p>
    <ErrorNotice v-if="notice" :message="notice" />
    <section v-if="scope" class="wm:flex wm:flex-col wm:gap-3">
      <p role="status" class="wm:text-sm" data-testid="workspace-backup-selection">
        {{ t.selection(scope.root, scope.files.length) }}
      </p>
      <WorkspaceBackupContents :scope="scope" />
      <div v-if="hasFiles">
        <UButton
          type="button"
          :label="saveLabel"
          :aria-disabled="busy || changed ? 'true' : undefined"
          data-testid="workspace-backup-save"
          @click="create"
        />
      </div>
    </section>
    <p v-if="saved" role="status" class="wm:text-sm" data-testid="workspace-backup-saved">
      {{ t.saved }} <span class="wm:font-mono wm:wrap-anywhere">{{ saved }}</span>
    </p>
    <WorkspaceRestore />
  </div>
</template>

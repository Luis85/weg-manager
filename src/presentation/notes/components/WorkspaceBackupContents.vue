<script setup lang="ts">
import type { WorkspaceBackupPreview } from "../../../application/notes";
import { useMessages } from "../../shell";

defineProps<{ readonly scope: WorkspaceBackupPreview }>();
const t = useMessages().notes.backup;
</script>

<template>
  <template v-if="scope.files.length > 0">
    <details>
      <summary class="wm:text-sm">{{ t.files }}</summary>
      <ul class="wm:flex wm:flex-col wm:gap-1 wm:pt-1">
        <li
          v-for="path in scope.files"
          :key="path"
          class="wm:font-mono wm:text-xs wm:wrap-anywhere"
        >
          {{ path }}
        </li>
      </ul>
    </details>
    <div v-if="scope.missing.length > 0" class="wm:flex wm:flex-col wm:gap-2">
      <h3 class="wm:text-sm wm:font-semibold wm:text-warning">{{ t.missing }}</h3>
      <ul class="wm:flex wm:flex-col wm:gap-1" data-testid="workspace-backup-missing">
        <li
          v-for="{ from, target } in scope.missing"
          :key="JSON.stringify([from, target])"
          class="wm:font-mono wm:text-xs wm:wrap-anywhere"
        >
          {{ from }} → {{ target }}
        </li>
      </ul>
    </div>
  </template>
  <p v-else class="wm:text-sm">{{ t.empty }}</p>
</template>

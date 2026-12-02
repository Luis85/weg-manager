<script setup lang="ts">
import type { WorkspaceRestorePreview } from "../../../application/notes";
import { useMessages } from "../../shell";

defineProps<{ readonly preview: WorkspaceRestorePreview }>();
const t = useMessages().notes.restore;
</script>

<template>
  <div class="wm:flex wm:flex-col wm:gap-3" data-testid="workspace-restore-selection">
    <dl class="wm:grid wm:grid-cols-[auto_1fr] wm:gap-x-3 wm:gap-y-1 wm:text-sm">
      <dt class="wm:font-medium">{{ t.root }}</dt>
      <dd class="wm:wrap-anywhere">{{ preview.root }}</dd>
      <dt class="wm:font-medium">{{ t.createdOn }}</dt>
      <dd>
        <time :datetime="preview.createdOn">{{ preview.createdOn }}</time>
      </dd>
      <dt class="wm:font-medium">{{ t.total }}</dt>
      <dd>{{ preview.total }}</dd>
      <dt class="wm:font-medium">{{ t.present }}</dt>
      <dd data-testid="workspace-restore-present">{{ preview.present.length }}</dd>
      <dt class="wm:font-medium">{{ t.pending }}</dt>
      <dd>{{ preview.total - preview.present.length }}</dd>
    </dl>
    <div v-if="preview.missing.length > 0" class="wm:flex wm:flex-col wm:gap-2">
      <h4 class="wm:text-sm wm:font-semibold wm:text-warning">
        {{ t.missing }} ({{ preview.missing.length }})
      </h4>
      <ul class="wm:flex wm:flex-col wm:gap-1" data-testid="workspace-restore-missing">
        <li
          v-for="{ from, target } in preview.missing"
          :key="JSON.stringify([from, target])"
          class="wm:font-mono wm:text-xs wm:wrap-anywhere"
        >
          {{ from }} → {{ target }}
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { RemovalReference } from "../../../application/matters";
import { useMessages } from "../../shell";

defineProps<{
  references: readonly RemovalReference[];
  original: boolean;
  blocked: boolean;
}>();
const t = useMessages().matters.privateContent;
</script>

<template>
  <section
    class="wm:flex wm:flex-col wm:gap-1"
    :aria-label="t.references"
    data-testid="retention-references"
  >
    <p class="wm:text-sm wm:font-medium">{{ t.references }}</p>
    <ul v-if="references.length" class="wm:list-disc wm:pl-5">
      <li
        v-for="reference in references"
        :key="`${reference.kind}:${reference.path}`"
        class="wm:wrap-break-word"
      >
        <span class="wm:text-sm wm:text-muted">{{ t.kinds[reference.kind] }}</span>
        <span class="wm:font-mono"> {{ reference.path }}</span>
      </li>
    </ul>
    <p v-else class="wm:text-sm wm:text-muted">{{ t.noReferences }}</p>
  </section>
  <p v-if="original" class="wm:text-sm" data-testid="retention-trash-warning">
    {{ t.trashWarning }}
  </p>
  <p class="wm:text-sm" data-testid="retention-copy-warning">{{ t.copyWarning }}</p>
  <p v-if="blocked" class="wm:text-sm wm:text-warning" data-testid="retention-blocked">
    {{ t.blocked }}
  </p>
</template>

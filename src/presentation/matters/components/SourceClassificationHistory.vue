<script setup lang="ts">
import type { ClassifiedSourceItem } from "../../../application/matters";
import { useMessages } from "../../shell";

defineProps<{ entries: ClassifiedSourceItem["history"] }>();
const t = useMessages().matters.sources.classification;
</script>

<template>
  <details v-if="entries.length > 0" class="wm:text-sm">
    <summary class="wm:cursor-pointer" data-testid="source-classification-history-open">
      {{ t.history }}
    </summary>
    <ol class="wm:mt-2 wm:flex wm:flex-col wm:gap-2" data-testid="source-classification-history">
      <li
        v-for="(entry, index) in entries"
        :key="index"
        class="wm:border-l-2 wm:border-default wm:pl-2"
      >
        <time class="wm:text-xs wm:text-muted" :datetime="entry.at">{{ entry.at }}</time>
        <p>
          {{
            entry.reviewed
              ? t.statuses.reviewed
              : t.change(
                  entry.previous === null ? t.statuses.unclassified : t.types[entry.previous],
                  t.types[entry.classification],
                )
          }}
        </p>
        <p v-if="entry.reason" class="wm:wrap-anywhere">{{ entry.reason }}</p>
      </li>
    </ol>
  </details>
</template>

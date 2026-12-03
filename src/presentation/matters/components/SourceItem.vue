<script setup lang="ts">
import { computed, onMounted, shallowRef, watch } from "vue";
import {
  readSourceClassification,
  RETENTION_HISTORY,
  sourceFiles,
  sourceText,
  type Source,
} from "../../../application/matters";
import { isWebLink, parseRetentionHistory } from "../../../domain/matters";
import { ErrorNotice, useAppEvents, useMessages, useQuery } from "../../shell";
import type { RetentionIntent } from "../private-content";
import PrivateContentAction from "./PrivateContentAction.vue";
import RetentionHistorySummary from "./RetentionHistorySummary.vue";
import SourceClassificationItem from "./SourceClassificationItem.vue";
import SourceOriginalItem from "./SourceOriginalItem.vue";

/**
 * One source of a matter (PBI-11 criterion 6): kind, subject, day and origin, the source link as
 * a link, the message text, and each original with its vault path: an image shown, any file
 * opened in Obsidian, a missing one marked. Read again whenever the note changes.
 */
const props = defineProps<{ source: Source }>();
const emit = defineEmits<{ retentionReview: [intent: RetentionIntent] }>();
const t = useMessages().matters.sources;
const files = useQuery(sourceFiles);
const originalFiles = shallowRef<NonNullable<typeof files.value.value>>([]);
const text = useQuery(sourceText);
const review = useQuery(readSourceClassification);
const classified = shallowRef<NonNullable<typeof review.value.value>>();
const loadOriginals = async () => {
  const result = await files.run(props.source);
  if (result._tag !== "success") return;
  originalFiles.value = [...new Map(result.value.map((file) => [file.path, file])).values()];
};
const refresh = async () => {
  if (!props.source.editable) return;
  const source = props.source;
  const result = await review.run(source);
  if (props.source.id !== source.id || result._tag === "interrupted") return;
  classified.value = result._tag === "success" ? result.value : undefined;
};
const load = () => {
  void loadOriginals();
  void text.run(props.source);
  void refresh();
};
onMounted(load);
watch(() => props.source.frontmatter, load);
watch(
  [() => props.source.id, () => props.source.values.community_id],
  () => {
    classified.value = undefined;
    originalFiles.value = [];
  },
  { flush: "sync" },
);
useAppEvents((event) => {
  if (
    event._tag !== "FileModified" &&
    event._tag !== "FileRenamed" &&
    event._tag !== "FileDeleted" &&
    event._tag !== "FileCreated"
  )
    return;
  if (event.path === props.source.path) return load();
  if (
    originalFiles.value.some(
      ({ path }) => path === event.path || (event._tag === "FileRenamed" && path === event.oldPath),
    )
  )
    load();
});
const values = computed(() => props.source.values);
const retention = computed(
  () => parseRetentionHistory(props.source.frontmatter[RETENTION_HISTORY]) ?? [],
);
watch(
  () => props.source.frontmatter[RETENTION_HISTORY],
  () => {
    classified.value = undefined;
    void refresh();
  },
);
const head = computed(() =>
  [
    values.value.kind === undefined ? undefined : t.kinds[values.value.kind],
    values.value.received_on === undefined ? undefined : t.received(values.value.received_on),
    values.value.origin,
  ]
    .filter((part) => part !== undefined)
    .join(" · "),
);
const link = computed(() => values.value.link);
const web = computed(() => link.value !== undefined && isWebLink(link.value));
const body = computed(() => (text.value.value ?? "").trim());
const mayReviewText = computed(() => props.source.editable && body.value !== "");
const originals = computed(
  () =>
    new Map(
      classified.value?.originals.flatMap((item) =>
        item.target.kind === "original" ? [[item.target.path, item] as const] : [],
      ) ?? [],
    ),
);
</script>

<template>
  <li
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-1 wm:border-l-2 wm:border-default wm:pl-2 wm:text-sm"
    data-testid="source"
  >
    <p class="wm:font-medium wm:wrap-anywhere" data-testid="source-title">
      {{ values.subject ?? source.fileName }}
    </p>
    <p class="wm:text-xs wm:wrap-anywhere wm:text-muted">{{ head }}</p>
    <a
      v-if="web"
      :href="link"
      target="_blank"
      rel="noopener noreferrer"
      class="wm:text-xs wm:wrap-anywhere wm:@max-[480px]:flex wm:@max-[480px]:min-h-[44px] wm:@max-[480px]:items-center"
      data-testid="source-link"
    >
      {{ link }}
    </a>
    <p v-else-if="link" class="wm:font-mono wm:text-xs wm:wrap-anywhere">{{ link }}</p>
    <p class="wm:whitespace-pre-wrap wm:wrap-anywhere" data-testid="source-body">
      {{ body === "" ? t.noText : body }}
    </p>
    <div v-if="mayReviewText" class="wm:flex">
      <PrivateContentAction
        :target="{ kind: 'source-text', source }"
        @review="emit('retentionReview', $event)"
      />
    </div>
    <SourceClassificationItem
      v-if="classified"
      :source="source"
      :item="classified.text"
      :body="classified.body"
      :refreshing="review.pending.value"
    />
    <ul class="wm:flex wm:flex-col wm:gap-2">
      <SourceOriginalItem
        v-for="file in originalFiles"
        :key="file.path"
        :file="file"
        :source="source"
        :classification="originals.get(file.path)"
        :refreshing="review.pending.value"
        @retention-review="emit('retentionReview', $event)"
      />
    </ul>
    <RetentionHistorySummary :history="retention" />
    <ErrorNotice v-if="review.message.value" :message="review.message.value" />
  </li>
</template>

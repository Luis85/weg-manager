<script setup lang="ts">
import { computed } from "vue";
import type { Matter } from "../../../application/matters";
import {
  BOARD_ACTOR,
  REACTION_KINDS,
  type EntryKind,
  type HistoryLine,
} from "../../../domain/matters";
import { useMessages } from "../../shell";
import { useReactionSources } from "../use-source-form";
import HistoryEntryRow from "./HistoryEntryRow.vue";

/**
 * The entries of a matter's history in file order (PBI-12): the day it happened (or that it is
 * unknown), what happened, then kind, who, source and when it was recorded, so the event and its
 * recording stay apart. A corrected entry says so, and a correction names what it corrects; a line
 * the plugin cannot read is shown as written.
 */
const props = defineProps<{
  matter: Matter;
  lines: readonly HistoryLine[];
  corrected: ReadonlySet<string>;
  contactNames: ReadonlyMap<string, string>;
  /** The shown number of each matter by id, for a split's or merge's related matters. */
  numbers: ReadonlyMap<string, string>;
}>();

const catalog = useMessages().matters;
const t = catalog.history;
const reactionKinds = new Set<EntryKind>(REACTION_KINDS);
const sources = useReactionSources(() => props.matter);
const sourceById = computed(() => new Map(sources.value.map((source) => [source.id, source])));
/** The text of each entry by its id, for a correction's label. */
const texts = computed(
  () =>
    new Map(
      props.lines.flatMap((line) =>
        line.kind === "entry" ? [[line.entry.id, line.entry.text]] : [],
      ),
    ),
);
const textOf = (id: string) => texts.value.get(id) ?? id;
/** The earlier due date of a `new_date` entry, in words. */
const previousOf = (previous: string | undefined) => {
  if (previous === undefined) return undefined;
  return previous === "none" ? t.previousNone : t.previous(previous);
};
/** The matters a split or merge entry names, by number. */
const relatedOf = (related: readonly string[] | undefined) =>
  related === undefined || related.length === 0
    ? undefined
    : t.related(related.map((id) => props.numbers.get(id) ?? id).join(", "));
const shown = computed(() =>
  props.lines.map((line, at) => {
    if (line.kind === "unreadable") return { key: `u${at}`, unreadable: line.line };
    const { entry } = line;
    const actor =
      entry.actor === BOARD_ACTOR ? t.board : (props.contactNames.get(entry.actor) ?? entry.actor);
    const reaction = reactionKinds.has(entry.kind);
    const summary = [
      entry.status === undefined ? undefined : t.statusTo(catalog.statuses[entry.status]),
      previousOf(entry.previous),
      entry.corrects === undefined ? undefined : t.correction(textOf(entry.corrects)),
      relatedOf(entry.related),
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      key: entry.id,
      day: entry.occurred_on ?? t.unknownDay,
      text: entry.text,
      meta: t.meta(
        t.kinds[entry.kind],
        actor,
        reaction ? undefined : entry.source,
        entry.recorded_on,
      ),
      corrected: props.corrected.has(entry.id),
      summary,
      reaction: reaction ? { entry, source: sourceById.value.get(entry.source_id) } : undefined,
    };
  }),
);
</script>

<template>
  <ol class="wm:flex wm:flex-col wm:gap-2" data-testid="history">
    <li
      v-for="line in shown"
      :key="line.key"
      class="wm:border-l-2 wm:border-default wm:pl-2 wm:text-sm"
      data-testid="history-entry"
    >
      <p v-if="'unreadable' in line" class="wm:text-muted">
        <span class="wm:font-mono">{{ line.unreadable }}</span> — {{ t.unreadable }}
      </p>
      <HistoryEntryRow v-else v-bind="line" />
    </li>
  </ol>
</template>

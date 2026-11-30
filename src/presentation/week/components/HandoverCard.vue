<script setup lang="ts">
import { computed } from "vue";
import type { Matter } from "../../../application/matters";
import type { ScopedHandover } from "../../../application/week";
import { OpenNoteButton } from "../../notes";
import { useMessages } from "../../shell";
import HandoverFocusItem from "./HandoverFocusItem.vue";

const props = defineProps<{
  entry: ScopedHandover;
  matters: readonly Matter[];
  communityName: (id: string) => string;
  overall: boolean;
}>();
const t = useMessages().week.handover;
const communities = computed(() => props.entry.communityIds.map(props.communityName).join(" · "));
const linkedMatter = (focus: ScopedHandover["focuses"][number]) =>
  props.matters.find(
    ({ id, editable, values }) =>
      id !== undefined &&
      id === focus.matterId &&
      editable &&
      values.community_id === focus.communityId,
  );
const focuses = computed(() =>
  props.entry.focuses.map((focus) => {
    const matter = linkedMatter(focus);
    return { focus, name: matter?.values.outcome ?? matter?.fileName };
  }),
);
</script>

<template>
  <article
    class="wm:flex wm:flex-col wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="last-handover"
  >
    <div class="wm:flex wm:flex-wrap wm:justify-between wm:gap-2">
      <div>
        <h4 class="wm:text-sm wm:font-semibold">{{ t.last }}</h4>
        <p class="wm:text-xs wm:text-muted">
          <time :datetime="entry.confirmedAt">{{ t.confirmed(entry.endedOn) }}</time>
          <span> · {{ communities }}</span>
        </p>
      </div>
      <OpenNoteButton v-if="overall && entry.path" :path="entry.path" :name="t.last" />
    </div>
    <ol v-if="focuses.length > 0" class="wm:flex wm:flex-col wm:gap-2">
      <HandoverFocusItem
        v-for="({ focus, name }, index) in focuses"
        :key="index"
        :focus="focus"
        :community="communityName(focus.communityId)"
        :matter-name="name"
      />
    </ol>
    <div v-if="entry.context">
      <h5 class="wm:text-sm wm:font-medium">{{ t.context }}</h5>
      <p class="wm:text-sm wm:whitespace-pre-wrap wm:wrap-anywhere">{{ entry.context }}</p>
    </div>
    <p v-else-if="entry.contextHidden" class="wm:text-xs wm:text-muted">{{ t.contextHidden }}</p>
  </article>
</template>

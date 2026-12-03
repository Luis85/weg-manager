<script setup lang="ts">
import USlideover from "@nuxt/ui/components/Slideover.vue";
import { computed, shallowRef, watch, type CSSProperties } from "vue";
import { useSurfaceWindow } from "../../shell";
import type { RecordSheetState } from "../use-record-screen";
import DiscardInputDialog from "./DiscardInputDialog.vue";

/**
 * The sheet a record screen edits a record in (VIEW-07), with the question before unsaved input is
 * discarded (PBI-72): while the form in `body` holds unsaved input the sheet does not close by
 * itself, and Escape, a pointer-down outside and its close control ask first, as the form's cancel
 * does through the screen's `close`. `state` is the screen's (`useRecordScreen`).
 */
const props = defineProps<{ title: string; state: RecordSheetState }>();

const open = computed({
  get: () => props.state.sheetOpen.value,
  set: (next: boolean) => {
    if (!next) props.state.requestClose();
  },
});

const viewportStyle = shallowRef<CSSProperties>();
watch([open, useSurfaceWindow()], ([opened, view], _previous, onCleanup) => {
  const viewport = view?.visualViewport;
  viewportStyle.value = undefined;
  if (!opened || !view || !viewport) return;

  // The keyboard can shrink and pan the visual viewport without moving fixed content.
  // A pinch zoom also shrinks it, but should leave the sheet's layout in place.
  const sync = () => {
    viewportStyle.value =
      viewport.scale === 1 && viewport.height < view.innerHeight
        ? { top: `${viewport.offsetTop}px`, maxHeight: `${viewport.height}px` }
        : undefined;
  };
  sync();
  viewport.addEventListener("resize", sync);
  viewport.addEventListener("scroll", sync);
  onCleanup(() => {
    viewport.removeEventListener("resize", sync);
    viewport.removeEventListener("scroll", sync);
  });
});

const content = computed(() => ({ ...props.state.sheet, style: viewportStyle.value }));

// The sheet lives in the portal, outside the frame's container. Its own width controls reflow.
const sheetUi = {
  content: "wm:@container/sheet",
  header: "wm:@max-[448px]/sheet:pe-16",
  close:
    "wm:@max-[448px]/sheet:top-2 wm:@max-[448px]/sheet:min-h-[44px] wm:@max-[448px]/sheet:min-w-[44px]",
  body: "wm:min-h-0 wm:p-0 wm:sm:p-0 wm:@max-[448px]/sheet:[&_button]:min-h-[44px] wm:@max-[448px]/sheet:[&_button]:min-w-[44px] wm:@max-[448px]/sheet:[&_:is(input:not([type=checkbox],[type=radio]),select,textarea)]:text-[16px] wm:pointer-coarse:@max-[448px]/sheet:pb-[env(safe-area-inset-bottom)]",
};
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title"
    :content="content"
    :dismissible="state.sheetDismissible.value"
    :ui="sheetUi"
    @close:prevent="state.requestClose"
  >
    <template #body>
      <slot name="body" />
    </template>
  </USlideover>
  <DiscardInputDialog
    :open="state.discarding.value"
    :content="state.discardDialog"
    @keep="state.keep"
    @discard="state.discard"
  />
</template>

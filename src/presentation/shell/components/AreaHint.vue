<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, onBeforeUnmount, onMounted, useId, useTemplateRef } from "vue";
import {
  addAreaHint,
  dismissAreaHint,
  removeAreaHint,
  visibleAreaHint,
  visibleAreaHintChanges,
  type AreaHintKind,
  type AreaHintTarget,
} from "../../../application/shell";
import { useAreaHintSurface } from "../area-hint-surface";
import { useCommand, useMessages } from "../runtime/use-runtime";
import { useStream } from "../runtime/use-stream";

const props = defineProps<{
  readonly area: AreaHintKind;
  readonly focusAfterDismiss?: HTMLElement | null;
}>();
const target: AreaHintTarget = {
  surface: useAreaHintSurface(),
  anchor: Symbol("area-hint"),
  area: props.area,
};
const { areaHints, weekHints } = useMessages().shell;
const text = areaHints[props.area];
const current = useStream(visibleAreaHint, visibleAreaHintChanges);
const visible = computed(() => current.value?.anchor === target.anchor);
const add = useCommand(addAreaHint);
const remove = useCommand(removeAreaHint);
const dismiss = useCommand(dismissAreaHint);
const group = useTemplateRef<HTMLElement>("group");
const titleId = useId();

let registration: ReturnType<typeof add.run> | undefined;
onMounted(() => {
  registration = add.run(target);
});
onBeforeUnmount(() => {
  // The view can close before add finishes. Remove this anchor only after it has registered.
  void registration?.then(() => remove.run(target));
});

const acknowledge = async () => {
  const element = group.value;
  if (!visible.value || element === null) return;
  const document = element.ownerDocument;
  const active = document.activeElement;
  const hadFocus = element.contains(active);
  const result = await dismiss.run(target);
  if (!hadFocus || result._tag !== "success") return;
  await nextTick();
  if (document.activeElement === document.body || document.activeElement === active) {
    props.focusAfterDismiss?.focus();
  }
};

const markUsed = () => {
  // The target may be used in the same gesture that activates its surface, before Vue paints it.
  void dismiss.run(target);
};

const escape = (event: KeyboardEvent) => {
  if (!visible.value || event.defaultPrevented) return;
  event.preventDefault();
  event.stopPropagation();
  void acknowledge();
};

defineExpose({ markUsed });
</script>

<template>
  <div
    ref="group"
    :role="visible ? 'group' : undefined"
    :aria-labelledby="visible ? titleId : undefined"
    :data-testid="visible ? 'area-hint-' + area : undefined"
    :class="
      visible
        ? 'wm:flex wm:flex-col wm:items-start wm:gap-1 wm:rounded-md wm:bg-elevated wm:px-3 wm:py-2 wm:text-sm'
        : 'wm:contents'
    "
    @keydown.esc="escape"
  >
    <div role="status" aria-atomic="true" :class="visible ? undefined : 'wm:sr-only'">
      <template v-if="visible">
        <p :id="titleId" class="wm:font-semibold">{{ text.title }}</p>
        <p>{{ text.detail }}</p>
      </template>
    </div>
    <UButton
      v-if="visible"
      type="button"
      size="xs"
      color="neutral"
      variant="outline"
      :label="weekHints.dismiss"
      data-testid="area-hint-dismiss"
      @click="acknowledge"
    />
  </div>
</template>

import { computed, watch } from "vue";
import { communitySelection, communitySelectionChanges } from "../../application/communities";
import { today, todayChanges } from "../../application/shell";
import { describeError } from "../../application/user-messages";
import { handoverList, handoverListChanges, readLatestHandover } from "../../application/week";
import { useAppEvents, useMessages, useQuery, useStream } from "../shell";

export const useWeekHandover = () => {
  const catalog = useMessages();
  const list = useStream(handoverList, handoverListChanges);
  const selection = useStream(communitySelection, communitySelectionChanges);
  const day = useStream(today, todayChanges);
  const scope = computed(() => selection.value.id);
  const ready = computed(() => selection.value.ready && list.value.ready);
  const read = useQuery(readLatestHandover);
  const refresh = () => {
    if (ready.value && list.value.failure === undefined) void read.run(scope.value);
  };
  watch([scope, ready, list, day], refresh, { immediate: true, flush: "sync" });
  useAppEvents((event) => {
    if (event._tag === "FileModified" && list.value.records.some(({ path }) => path === event.path))
      refresh();
  });
  const current = computed(() =>
    ready.value && list.value.failure === undefined ? read.value.value : undefined,
  );
  const loading = computed(() => !ready.value || read.pending.value);
  const message = computed(() => {
    const failure = list.value.failure;
    return failure === undefined ? read.message.value : describeError(failure, catalog);
  });
  return { current, loading, message, scope, list };
};

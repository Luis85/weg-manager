import { computed, onScopeDispose, shallowRef, watch } from "vue";
import {
  communityList,
  communityListChanges,
  communitySelection,
  communitySelectionChanges,
} from "../../application/communities";
import {
  matterList,
  matterListChanges,
  sourceList,
  sourceListChanges,
} from "../../application/matters";
import { rebuildNoteIndex } from "../../application/notes";
import { readOverview, type OverviewData } from "../../application/overview";
import { today, todayChanges } from "../../application/shell";
import { describeError } from "../../application/user-messages";
import { handoverList, handoverListChanges } from "../../application/week";
import { useAppEvents, useCommand, useMessages, useQuery, useSettings, useStream } from "../shell";

export const useOverview = () => {
  const catalog = useMessages();
  const t = catalog.overview;
  const selection = useStream(communitySelection, communitySelectionChanges);
  const communities = useStream(communityList, communityListChanges);
  const matters = useStream(matterList, matterListChanges);
  const sources = useStream(sourceList, sourceListChanges);
  const handovers = useStream(handoverList, handoverListChanges);
  const day = useStream(today, todayChanges);
  const settings = useSettings();
  const read = useQuery(readOverview);
  const rebuild = useCommand(() => rebuildNoteIndex);
  const data = shallowRef<OverviewData>();
  const refreshing = shallowRef(false);
  const scope = computed(() => selection.value.id);
  const lists = computed(() => [communities.value, matters.value, sources.value]);
  const failure = computed(() => lists.value.find((list) => list.failure)?.failure);
  const handoversSettled = computed(
    () => handovers.value.ready || handovers.value.failure !== undefined,
  );
  const ready = computed(
    () =>
      selection.value.ready && handoversSettled.value && lists.value.every((list) => list.ready),
  );
  const canRead = computed(() => ready.value && failure.value === undefined);
  const retryable = computed(() => failure.value !== undefined);
  const message = computed(() => {
    if (failure.value !== undefined) return describeError(failure.value, catalog);
    return read.message.value;
  });
  const labels = computed(
    () =>
      new Map(communities.value.records.map((row) => [row.id, row.values.name ?? row.fileName])),
  );
  const communityName = (id: string | undefined) => labels.value.get(id) ?? t.unknownCommunity;
  const scopeName = computed(() =>
    scope.value === undefined ? t.allCommunities : communityName(scope.value),
  );
  const trackedPaths = computed(
    () =>
      new Set(
        [
          ...matters.value.records.filter(
            (row) => scope.value === undefined || row.values.community_id === scope.value,
          ),
          ...handovers.value.records,
        ].map((row) => row.path),
      ),
  );

  let timer: number | undefined;
  let revision = 0;
  const refresh = async () => {
    refreshing.value = canRead.value;
    if (!refreshing.value) return;
    const current = ++revision;
    const result = await read.run(scope.value);
    if (current !== revision) return;
    if (result._tag === "success") data.value = result.value;
    refreshing.value = false;
  };
  const schedule = () => {
    if (!canRead.value) return;
    revision += 1;
    refreshing.value = true;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void refresh(), 120);
  };
  watch(
    [scope, canRead],
    () => {
      window.clearTimeout(timer);
      revision += 1;
      data.value = undefined;
      void refresh();
    },
    { immediate: true, flush: "sync" },
  );
  watch([matters, sources, handovers, day, () => settings.value.weekStart], schedule);
  useAppEvents((event) => {
    if (event._tag === "FileModified" && trackedPaths.value.has(event.path)) schedule();
  });
  onScopeDispose(() => window.clearTimeout(timer));

  const retry = () => (retryable.value ? rebuild.run() : refresh());
  return {
    t,
    data,
    message,
    scope,
    scopeName,
    communityName,
    retry,
    refreshing,
    communities,
    matters,
  };
};

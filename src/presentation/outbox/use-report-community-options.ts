import { computed } from "vue";
import { communityList, communityListChanges } from "../../application/communities";
import { selectableIds } from "../../domain/communities";
import { useStream } from "../shell";

export const useReportCommunityOptions = (placeholder: string) => {
  const state = useStream(communityList, communityListChanges);
  const options = computed(() => {
    const rows = state.value.records;
    const valid = new Set(selectableIds(rows));
    return [
      { value: "", label: placeholder },
      ...rows.flatMap(({ id, values, fileName }) =>
        id !== undefined && valid.delete(id) ? [{ value: id, label: values.name ?? fileName }] : [],
      ),
    ];
  });
  return { state, options };
};

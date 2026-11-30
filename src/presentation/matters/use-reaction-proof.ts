import { computed, shallowRef, watch } from "vue";
import {
  readReactionSourceProof,
  type Matter,
  type ReactionSourceProof,
  type Source,
} from "../../application/matters";
import { useQuery } from "../shell";
import { useReactionSources } from "./use-source-form";

export const useReactionProof = (matter: () => Matter, invalidated: () => void) => {
  const sources = useReactionSources(matter);
  const selected = shallowRef<Source>();
  const changed = shallowRef(false);
  const read = useQuery(readReactionSourceProof);
  const proof = computed<ReactionSourceProof | undefined>(() => {
    const result = read.value.value;
    return selected.value !== undefined && result?.source.id === selected.value.id
      ? result
      : undefined;
  });
  const choose = (id: string) => {
    selected.value = sources.value.find((row) => row.id === id);
    changed.value = false;
    if (selected.value !== undefined) void read.run(selected.value);
  };
  const clear = () => {
    selected.value = undefined;
    changed.value = true;
    invalidated();
  };
  watch(sources, (available) => {
    const reviewed = selected.value;
    if (reviewed === undefined) return;
    const current = available.find(({ id }) => id === reviewed.id);
    if (
      current?.path === reviewed.path &&
      JSON.stringify(current.frontmatter) === JSON.stringify(reviewed.frontmatter)
    )
      return;
    clear();
  });
  return { sources, selected, changed, read, proof, choose };
};

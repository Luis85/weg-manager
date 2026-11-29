import type { Source } from "../../application/matters";

export type DecisionSource = {
  readonly value: string;
  readonly label: string;
  readonly path: string;
};

type Scope = {
  readonly community: string | undefined;
  readonly matters: readonly string[];
};

/** A source from the card's community, linked to at least one of the card's matters. */
export const decisionSources = (
  scope: Scope,
  sources: readonly Source[],
): readonly DecisionSource[] =>
  sources.flatMap((source) => {
    const { id, values } = source;
    if (!source.editable || id === undefined || values.community_id !== scope.community) return [];
    if (!values.matter_ids?.some((matterId) => scope.matters.includes(matterId))) return [];
    return [{ value: id, label: values.subject ?? source.fileName, path: source.path }];
  });

/** A captured source without a matter link still needs checking before it can back this card. */
export const unassignedSourceCount = (
  community: string | undefined,
  sources: readonly Source[],
): number =>
  sources.filter(
    ({ values }) => values.community_id === community && (values.matter_ids?.length ?? 0) === 0,
  ).length;

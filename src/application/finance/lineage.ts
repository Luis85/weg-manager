export const chainFor = <T>(graph: ReadonlyMap<string, T>, id: string) => {
  const chain = graph.get(id);
  if (chain === undefined) throw new Error("Missing ledger lineage.");
  return chain;
};

/** Valid successors must point to a compatible member of the same ledger. A fork needs clarification. */
export const lineages = <T extends { id: string }>(
  rows: readonly T[],
  predecessor: (row: T) => string | undefined,
  compatible: (row: T, previous: T) => boolean,
) => {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const children = new Map<string, number>();
  const parentOf = (row: T) => byId.get(predecessor(row) ?? "");
  for (const row of rows) {
    const parent = parentOf(row);
    if (parent !== undefined && compatible(row, parent)) {
      children.set(parent.id, (children.get(parent.id) ?? 0) + 1);
    }
  }
  const chainOf = (row: T) => {
    const ancestors = new Set([row.id]);
    let node = row;
    while (predecessor(node) !== undefined) {
      const parent = parentOf(node);
      if (parent === undefined || !compatible(node, parent) || ancestors.has(parent.id))
        return { ancestors, valid: false };
      ancestors.add(parent.id);
      if (children.get(parent.id) !== 1) return { ancestors, valid: false };
      node = parent;
    }
    return { ancestors, valid: true };
  };
  return new Map(rows.map((row) => [row.id, { ...chainOf(row), previous: children.has(row.id) }]));
};

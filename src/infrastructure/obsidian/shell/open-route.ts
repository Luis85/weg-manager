import type { Workspace, WorkspaceLeaf } from "obsidian";
import type { RouteLike } from "../../../application/shell";
import { SHELL_VIEW_TYPE } from "./shell-view";

const setRoute = (leaf: WorkspaceLeaf, route?: RouteLike) =>
  leaf.setViewState({
    type: SHELL_VIEW_TYPE,
    active: true,
    ...(route === undefined ? {} : { state: { route } }),
  });

/**
 * Opens a route from outside the surface (a command, the ribbon): sets it in the first open view,
 * or in a new tab when none is open, and reveals that view. Setting it on an open view is a
 * navigation, so the view's history records it. Without a route, an open view keeps its own and a
 * new one starts on the start route.
 */
export const openRoute = async <R extends RouteLike>(
  workspace: Workspace,
  route?: R,
): Promise<void> => {
  const existing = workspace.getLeavesOfType(SHELL_VIEW_TYPE)[0];
  const leaf = existing ?? workspace.getLeaf(true);
  if (existing === undefined || route !== undefined) {
    await setRoute(leaf, route);
  }
  await workspace.revealLeaf(leaf);
};

const routeName = (leaf: WorkspaceLeaf): unknown => {
  const route: unknown = leaf.getViewState().state?.["route"];
  return typeof route === "object" && route !== null && "name" in route ? route.name : undefined;
};

/** Reuses setup's own tab, keeping any other opened views at their routes. */
export const openSetupTab = async (
  workspace: Workspace,
  setup: RouteLike,
  signal: AbortSignal,
): Promise<void> => {
  if (signal.aborted) return;
  const existing = workspace
    .getLeavesOfType(SHELL_VIEW_TYPE)
    .find((leaf) => routeName(leaf) === setup.name);
  const leaf = existing ?? workspace.getLeaf("tab");
  if (existing === undefined) await setRoute(leaf, setup);
  if (signal.aborted) return;
  await workspace.revealLeaf(leaf);
  if (!signal.aborted) workspace.setActiveLeaf(leaf, { focus: true });
};

import type { ModuleScreens } from "../shell";

/**
 * The notes module's screens (ADR 0006): the data issues and workspace backup sections.
 * Vue-free: each component loads when it is first shown.
 */
export const notesScreens = {
  screens: {},
  sections: {
    backup: {
      label: (catalog) => catalog.notes.backup.title,
      component: () => import("./components/WorkspaceBackup.vue").then((module) => module.default),
    },
    "data-issues": {
      label: (catalog) => catalog.notes.dataIssues.title,
      component: () => import("./components/DataIssues.vue").then((module) => module.default),
      badge: () => import("./components/DataIssuesBadge.vue").then((module) => module.default),
    },
  },
} satisfies ModuleScreens<"notes">;

import type { ModuleScreens } from "../shell";

/**
 * The notes module's screens (ADR 0006): data issues, workspace backup and the Help action.
 * Vue-free: each component loads when it is first shown.
 */
export const notesScreens = {
  screens: {},
  help: () => import("./components/HelpFileContracts.vue").then((module) => module.default),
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

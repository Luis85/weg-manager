import { HELP_SECTION } from "../../application/shell";
import type { ModuleScreens } from "./routing";

/**
 * The shell's screens (ADR 0008): the settings screen, whose sections the modules add. Vue-free:
 * the screen loads with the shell's `index.ts` when it is first shown.
 */
export const shellScreens = {
  screens: { settings: () => import("./index").then(({ SettingsScreen }) => SettingsScreen) },
  sections: {
    [HELP_SECTION]: {
      label: (catalog) => catalog.shell.help.title,
      component: () => import("./components/LocalHelp.vue").then((module) => module.default),
    },
  },
} satisfies ModuleScreens<"shell">;

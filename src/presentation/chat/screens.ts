import type { ModuleScreens } from "../shell";

export const chatScreens = {
  screens: { chat: () => import("./ChatScreen.vue").then((screen) => screen.default) },
  help: () => import("./HelpChat.vue").then((entry) => entry.default),
  sections: {},
} satisfies ModuleScreens<"chat">;

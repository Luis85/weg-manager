import type { ModuleScreens } from "../shell";

export const googleScreens = {
  screens: {
    google: () => import("./components/GoogleScreen.vue").then((screen) => screen.default),
  },
  sections: {},
} satisfies ModuleScreens<"google">;

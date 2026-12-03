import type { ModuleScreens } from "../shell";

export const calendarScreens = {
  screens: {
    "calendar-export": () => import("./index").then(({ calendarScreen }) => calendarScreen),
  },
  sections: {},
} satisfies ModuleScreens<"calendar">;

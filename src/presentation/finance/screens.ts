import type { ModuleScreens } from "../shell";

export const financeScreens = {
  screens: {
    "invoice-balance": () => import("./index").then(({ financeScreen }) => financeScreen),
  },
  sections: {},
} satisfies ModuleScreens<"finance">;

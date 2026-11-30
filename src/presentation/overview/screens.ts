import { OVERVIEW } from "../../application/overview";
import type { ModuleScreens } from "../shell";

export const overviewScreens = {
  screens: {
    overview: () => import("./index").then(({ overviewScreen }) => overviewScreen),
  },
  sections: {},
  menu: [
    {
      route: OVERVIEW,
      label: (catalog) => catalog.overview.route,
      icon: "i-lucide-layout-dashboard",
      order: 10,
    },
  ],
} satisfies ModuleScreens<"overview">;

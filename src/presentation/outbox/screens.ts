import { OUTBOX } from "../../application/outbox";
import type { ModuleScreens } from "../shell";

export const outboxScreens = {
  screens: {
    outbox: () => import("./index").then(({ outboxScreen }) => outboxScreen),
    output: () => import("./index").then(({ outputScreen }) => outputScreen),
  },
  sections: {},
  menu: [
    { route: OUTBOX, label: (catalog) => catalog.outbox.route, icon: "i-lucide-mail", order: 40 },
  ],
} satisfies ModuleScreens<"outbox">;

import { OUTBOX } from "../../application/outbox";
import type { ModuleScreens } from "../shell";

export const outboxScreens = {
  screens: {
    agenda: () => import("./components/AgendaScreen.vue").then((screen) => screen.default),
    outbox: () => import("./index").then(({ outboxScreen }) => outboxScreen),
    output: () => import("./index").then(({ outputScreen }) => outputScreen),
    quarterly: () => import("./components/QuarterlyScreen.vue").then((screen) => screen.default),
  },
  sections: {},
  menu: [
    { route: OUTBOX, label: (catalog) => catalog.outbox.route, icon: "i-lucide-mail", order: 40 },
  ],
} satisfies ModuleScreens<"outbox">;

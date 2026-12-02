import type { ModuleScreens } from "../shell";

export const feedbackScreens = {
  screens: {
    "product-feedback": () => import("./index").then(({ feedbackScreen }) => feedbackScreen),
  },
  help: () => import("./index").then(({ helpFeedback }) => helpFeedback),
  sections: {},
} satisfies ModuleScreens<"feedback">;

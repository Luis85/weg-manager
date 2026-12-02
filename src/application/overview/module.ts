import { defineModule } from "../module";
import { firstStepsLayer, showFirstSteps } from "./first-steps";
import { overviewDe } from "./i18n/de";
import { overviewEn } from "./i18n/en";
import { OverviewRoute } from "./routes";

export const overviewModule = defineModule({
  name: "overview",
  catalog: { de: overviewDe, en: overviewEn },
  routes: [OverviewRoute],
  services: firstStepsLayer,
  commands: [
    {
      id: "show-first-steps",
      name: (messages) => messages.overview.firstSteps.restore,
      action: { _tag: "run", effect: showFirstSteps },
    },
  ],
});

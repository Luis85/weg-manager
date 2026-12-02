import { Schema } from "effect";
import { defineModule } from "../module";
import { firstStepsLayer, showFirstSteps } from "./first-steps";
import { overviewDe } from "./i18n/de";
import { overviewEn } from "./i18n/en";
import type { InvalidPeriodAnalysisError } from "./period-analysis";
import { OverviewRoute, PeriodAnalysisRoute } from "./routes";

export const overviewModule = defineModule({
  name: "overview",
  catalog: { de: overviewDe, en: overviewEn },
  errors: {
    tags: { InvalidPeriodAnalysisError: true },
    describe: (error: InvalidPeriodAnalysisError, catalog) => ({
      severity: "warning",
      ...catalog.analysis.errors[error.reason],
    }),
  },
  routes: [Schema.Union([OverviewRoute, PeriodAnalysisRoute])],
  services: firstStepsLayer,
  commands: [
    {
      id: "show-first-steps",
      name: (messages) => messages.overview.firstSteps.restore,
      action: { _tag: "run", effect: showFirstSteps },
    },
  ],
});

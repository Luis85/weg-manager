import { defineModule } from "../module";
import { overviewDe } from "./i18n/de";
import { overviewEn } from "./i18n/en";
import { OverviewRoute } from "./routes";

export const overviewModule = defineModule({
  name: "overview",
  catalog: { de: overviewDe, en: overviewEn },
  routes: [OverviewRoute],
});

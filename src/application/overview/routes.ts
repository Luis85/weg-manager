import { Schema } from "effect";

export const OVERVIEW = { name: "overview" } as const;
export const PERIOD_ANALYSIS = { name: "period-analysis" } as const;
export const OverviewRoute = Schema.Struct({ name: Schema.Literal(OVERVIEW.name) });
export const PeriodAnalysisRoute = Schema.Struct({ name: Schema.Literal(PERIOD_ANALYSIS.name) });

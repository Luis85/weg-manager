import { Schema } from "effect";

export const OVERVIEW = { name: "overview" } as const;
export const OverviewRoute = Schema.Struct({ name: Schema.Literal(OVERVIEW.name) });

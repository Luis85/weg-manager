import { Schema } from "effect";
import { matterAnchoredRoute } from "../matters";

export const OUTBOX = { name: "outbox" } as const;
export const QUARTERLY = { name: "quarterly" } as const;
export const AGENDA = { name: "agenda" } as const;
export const OutboxRoute = Schema.Struct({ name: Schema.Literal(OUTBOX.name) });
export const QuarterlyRoute = Schema.Struct({ name: Schema.Literal(QUARTERLY.name) });
export const AgendaRoute = Schema.Struct({ name: Schema.Literal(AGENDA.name) });
export const OutputRoute = matterAnchoredRoute("output");

import { Schema } from "effect";

export const OUTBOX = { name: "outbox" } as const;
export const OutboxRoute = Schema.Struct({ name: Schema.Literal(OUTBOX.name) });

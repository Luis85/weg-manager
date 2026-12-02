import { Schema } from "effect";
import { parseRecordId } from "../../domain/notes";

export const OUTBOX = { name: "outbox" } as const;
export const QUARTERLY = { name: "quarterly" } as const;
export const AGENDA = { name: "agenda" } as const;
export const OutboxRoute = Schema.Struct({ name: Schema.Literal(OUTBOX.name) });
export const QuarterlyRoute = Schema.Struct({ name: Schema.Literal(QUARTERLY.name) });
export const AgendaRoute = Schema.Struct({ name: Schema.Literal(AGENDA.name) });
export const OutputRoute = Schema.Struct({
  name: Schema.Literal("output"),
  matterId: Schema.String.check(Schema.makeFilter((id) => parseRecordId(id)?.type === "matter")),
});

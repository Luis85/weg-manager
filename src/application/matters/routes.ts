import { Schema } from "effect";
import { parseRecordId } from "../../domain/notes";

/** The matters screen (ADR 0008): the design's `vorgaenge`, a navigation entry of its own. */
export const MATTERS = { name: "matters" } as const;

/** The route schema of the matters screen. */
export const MattersRoute = Schema.Struct({ name: Schema.Literal(MATTERS.name) });

export const matterAnchoredRoute = <const Name extends string>(name: Name) =>
  Schema.Struct({
    name: Schema.Literal(name),
    matterId: Schema.String.check(Schema.makeFilter((id) => parseRecordId(id)?.type === "matter")),
  });

export const OfferComparisonRoute = matterAnchoredRoute("offer-comparison");

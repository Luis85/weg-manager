import { Schema } from "effect";
import { parseRecordId } from "../../domain/notes";

/** The matters screen (ADR 0008): the design's `vorgaenge`, a navigation entry of its own. */
export const MATTERS = { name: "matters" } as const;

const MatterId = Schema.String.check(
  Schema.makeFilter((id) => parseRecordId(id)?.type === "matter"),
);

/** The matters list or one matter's expanded file. */
export const MattersRoute = Schema.Struct({
  name: Schema.Literal(MATTERS.name),
  matterId: Schema.optionalKey(MatterId),
});

export const matterAnchoredRoute = <const Name extends string>(name: Name) =>
  Schema.Struct({
    name: Schema.Literal(name),
    matterId: MatterId,
  });

export const OfferComparisonRoute = matterAnchoredRoute("offer-comparison");

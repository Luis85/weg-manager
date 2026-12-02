import { Schema } from "effect";

export class InvalidOfferError extends Schema.TaggedError<InvalidOfferError>()(
  "InvalidOfferError",
  {
    reason: Schema.Literals(["field", "scope", "stale", "revision", "reason"]),
  },
) {}

export const invalidOffer = (reason: InvalidOfferError["reason"]) =>
  new InvalidOfferError({ reason });

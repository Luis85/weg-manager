import { Schema } from "effect";

export const PRODUCT_FEEDBACK = { name: "product-feedback" } as const;
export const ProductFeedbackRoute = Schema.Struct({
  name: Schema.Literal(PRODUCT_FEEDBACK.name),
});

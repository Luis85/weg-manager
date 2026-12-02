import { productFeedbackType } from "../../domain/feedback";
import { defineModule } from "../module";
import type { UserMessage } from "../shell";
import { FEEDBACK_ERROR_TAGS, type FeedbackError } from "./errors";
import type { FeedbackCatalog } from "./i18n/catalog";
import { feedbackDe } from "./i18n/de";
import { feedbackEn } from "./i18n/en";
import { ProductFeedbackRoute } from "./routes";

const describeFeedbackError = (error: FeedbackError, { errors }: FeedbackCatalog): UserMessage => {
  switch (error._tag) {
    case "InvalidProductFeedbackError":
      return { severity: "warning", ...errors.record };
    case "InvalidReassessmentError":
      return { severity: "warning", ...errors.reassessment[error.reason] };
    case "InvalidFeedbackHandoffError":
      return { severity: "warning", ...errors.handoff[error.reason] };
  }
};

export const feedbackModule = defineModule({
  name: "feedback",
  catalog: { de: feedbackDe, en: feedbackEn },
  errors: { tags: FEEDBACK_ERROR_TAGS, describe: describeFeedbackError },
  noteTypes: [productFeedbackType],
  routes: [ProductFeedbackRoute],
});

import type { ProductFeedbackFieldIssue, productFeedbackType } from "../../../domain/feedback";
import type { RecordTexts } from "../../notes";

type Text = { readonly title: string; readonly detail: string };

export type FeedbackCatalog = RecordTexts<ProductFeedbackFieldIssue> & {
  readonly fields: Readonly<Record<keyof typeof productFeedbackType.fields, string>>;
  readonly title: string;
  readonly help: string;
  readonly open: string;
  readonly loading: string;
  readonly empty: string;
  readonly add: string;
  readonly edit: string;
  readonly cancel: string;
  readonly save: string;
  readonly linkHelp: string;
  readonly readOnly: string;
  readonly reassessment: {
    readonly title: string;
    readonly version: string;
    readonly text: string;
    readonly save: string;
    readonly saved: string;
  };
  readonly handoff: {
    readonly title: string;
    readonly detail: string;
    readonly draft: string;
    readonly showPreview: string;
    readonly preview: string;
    readonly approval: string;
    readonly copy: string;
    readonly copied: string;
  };
  readonly errors: {
    readonly record: Text;
    readonly reassessment: Readonly<Record<"field" | "history", Text>>;
    readonly handoff: Readonly<Record<"draft" | "unreviewed", Text>>;
  };
};

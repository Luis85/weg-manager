import type { DeadlineState, DecisionCardIssue, SentenceCode } from "../../../domain/week";
import type { RecordTexts } from "../../notes";
import type { handoverDe } from "./handover";

type Text = { readonly title: string; readonly detail: string };

/**
 * Every text of the week module the user sees, for one language: the module's part of the app's
 * `Catalog` (`src/application/messages.ts`). Both languages are typed against it.
 */
export type WeekCatalog = {
  /** The frame's navigation entry of the week screen. */
  readonly route: string;
  readonly handover: typeof handoverDe;
  readonly screen: {
    title(weekOf: string): string;
    readonly intro: string;
    /** When the briefing was computed: on opening, never by a background run (K-04). */
    computed(day: string, time: string): string;
    timeTarget(minutes: number): string;
    readonly loading: string;
  };
  readonly briefing: {
    readonly title: string;
    readonly computedTitle: string;
    readonly savedTitle: string;
    readonly edit: string;
    readonly editTitle: string;
    readonly hint: string;
    readonly save: string;
    readonly cancel: string;
    /** One sentence per code: its count and the records it names. */
    readonly sentences: Readonly<Record<SentenceCode, (count: number, refs: string) => string>>;
  };
  readonly deadlines: {
    readonly title: string;
    readonly none: string;
    readonly states: Readonly<Record<DeadlineState, string>>;
  };
  readonly todos: { readonly title: string; readonly none: string };
  readonly coverage: {
    readonly title: string;
    sources(count: number, thisWeek: number): string;
    unchecked(count: number): string;
    withoutSource(count: number): string;
    withoutDate(count: number): string;
    readonly noGaps: string;
    /** That no mailbox is read: the sources are what was captured (DF-08). */
    readonly scope: string;
  };
  /** The decisions of the week (PBI-14). */
  readonly decisions: {
    readonly title: string;
    budget(selected: number, budget: number): string;
    readonly hint: string;
    readonly none: string;
    readonly urgentTitle: string;
    readonly urgentHint: string;
    backlogTitle(count: number): string;
    readonly reasons: {
      readonly overdue: (day: string) => string;
      readonly "due-this-week": (day: string) => string;
      readonly due: (day: string) => string;
      readonly age: (days: number) => string;
      readonly "age-unknown": () => string;
      readonly focus: () => string;
    };
    nextStep(step: string): string;
  };
  readonly decisionCard: {
    readonly review: string;
    reviewFor(title: string): string;
    readonly title: string;
    readonly save: string;
    readonly cancel: string;
    readonly readOnly: string;
    readonly options: string;
    readonly optionsIncomplete: string;
    option(number: number): string;
    readonly none: string;
    readonly noSource: string;
    readonly missingSource: string;
    unchecked(count: number): string;
    readonly record: RecordTexts<DecisionCardIssue>;
  };
  readonly decisionAction: {
    readonly title: string;
    readonly choose: string;
    readonly saveDraft: string;
    readonly saveFirst: string;
    readonly stage: string;
    readonly defer: string;
    readonly reopen: string;
    readonly editLocked: string;
    confirmedAt(at: string): string;
    deferredUntil(day: string): string;
    readonly history: string;
    readonly batchTitle: string;
    readonly batchResults: string;
    confirm(count: number): string;
    removeFor(title: string): string;
    readonly remove: string;
    readonly confirmed: string;
    readonly failed: string;
    readonly states: Readonly<
      Record<"open" | "decided" | "deferred" | "parked" | "withdrawn", string>
    >;
    readonly choiceIssues: Readonly<Record<"choice.required" | "choice.option-missing", string>>;
    readonly reviewIssues: Readonly<Record<"review-on.invalid" | "review-on.past", string>>;
  };
  readonly followUp: {
    readonly action: string;
    readonly preview: string;
    readonly todo: string;
    readonly message: string;
    readonly internal: string;
    readonly includeMessage: string;
    readonly recipient: string;
    readonly chooseRecipient: string;
    readonly noRecipients: string;
    readonly body: string;
    readonly messageHint: string;
    readonly stage: string;
    readonly staged: string;
    readonly remove: string;
    readonly results: string;
    readonly existing: string;
    readonly withdraw: string;
    readonly withdrawTitle: string;
    readonly withdrawDetail: string;
    readonly cancel: string;
    readonly recipientRequired: string;
    readonly messageRequired: string;
    prepare(count: number): string;
    removeFor(title: string): string;
    readonly outcomes: Readonly<Record<"prepared" | "partial" | "failed", string>>;
    readonly states: Readonly<Record<"current" | "needs-review" | "superseded", string>>;
  };
  readonly escalation: {
    readonly title: string;
    readonly none: string;
    readonly promiseOn: string;
    readonly currentDue: string;
    readonly assignedStage: string;
    readonly communicatedDue: string;
    readonly unknownDate: string;
    readonly noAssignment: string;
    readonly noDue: string;
    readonly unknownMeaning: string;
    readonly unknownCheck: string;
    readonly evidence: string;
    readonly gaps: string;
    readonly sources: string;
    readonly noSources: string;
    readonly receipts: string;
    readonly currentReceipt: string;
    readonly noReceipts: string;
    readonly correction: string;
    readonly review: string;
    readonly proposal: string;
    readonly reviewNeeded: string;
    readonly assign: string;
    readonly edit: string;
    readonly chooseStage: string;
    readonly stage: string;
    readonly assignSave: string;
    readonly unassigned: string;
    readonly approvals: {
      readonly select: string;
      readonly approve: string;
      readonly approved: string;
      readonly stale: string;
      readonly loadingBasis: string;
      readonly approveScope: string;
      readonly approvedResult: string;
      readonly failedResult: string;
      readonly acute: string;
      readonly acuteReason: string;
      readonly acuteSave: string;
      readonly acuteMissing: string;
      readonly pause: string;
      readonly editPause: string;
      readonly pauseReason: string;
      readonly resumeOn: string;
      readonly pauseSave: string;
      readonly pauseMissing: string;
      readonly resumeInvalid: string;
      readonly resumeFuture: string;
      readonly critical: string;
      readonly history: string;
      readonly resumeReview: string;
      readonly unknownCommunity: string;
      readonly weeklyEntry: string;
      readonly acuteEntry: string;
      readonly pauseEntry: string;
      count(count: number): string;
      pausedUntil(day: string): string;
      week(weekOf: string): string;
    };
    readonly notEscalation: string;
    wordingForReceipt(day: string, recipient: string): string;
    proposedDate(day: string): string;
    readonly stages: Readonly<
      Record<"ask_for_date" | "request_reply" | "formal_follow_up" | "report", string>
    >;
    readonly gapsText: Readonly<
      Record<
        | "unknown-matter-source"
        | "no-linked-sources"
        | "undated-source"
        | "unconfirmed-promise-date"
        | "responsible-contact-unconfirmed"
        | "unassigned-sources"
        | "receipt-unconfirmed",
        string
      >
    >;
    readonly clarification: Readonly<
      Record<
        | "unassigned-receipt"
        | "reply-date"
        | "ambiguous-receipt"
        | "ambiguous-assignment"
        | "responsible-contact"
        | "receipt-unconfirmed",
        string
      >
    >;
    readonly issues: Readonly<
      Record<
        | "stage.invalid"
        | "response-date.invalid"
        | "response-date.before-dispatch"
        | "response-date.not-applicable",
        string
      >
    >;
    readonly wait: Readonly<Record<"promise" | "reply" | "seven-days", (day: string) => string>>;
  };
  readonly errors: {
    readonly followUp: Readonly<
      Record<"confirmation" | "recipient" | "message" | "duplicate", Text>
    >;
    readonly changed: Text;
    readonly decisionInvalid: Text;
    readonly decisionDuplicate: Text;
    readonly decisionUnavailable: Text;
    readonly decisionAssociation: Text;
    readonly decisionChanged: Text;
  };
};

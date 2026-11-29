import { Schema } from "effect";
import { TEXT_MAX_LENGTH } from "../matters";
import {
  date,
  defineNoteType,
  isCalendarDate,
  lineOfText,
  reference,
  required,
  text,
} from "../notes";
import type { CalendarDay } from "../shell";
import { addDays } from "../week";

export const ESCALATION_STAGES = ["ask_for_date", "request_reply", "formal_follow_up"] as const;
const AssignmentStage = Schema.Literals([...ESCALATION_STAGES, "not_escalation"]);
type EscalationStage = (typeof ESCALATION_STAGES)[number];

/** One deliberately classified actual dispatch for one matter. */
export const escalationAssignmentType = defineNoteType({
  type: "escalation-assignment",
  version: 1,
  folder: "Eskalationszuordnungen",
  fields: {
    title: required(text({ schema: lineOfText(TEXT_MAX_LENGTH), issue: "title.invalid" })),
    community_id: required(reference("community")),
    matter_id: required(reference("matter")),
    dispatch_id: required(reference("dispatch")),
    stage: required(text({ schema: AssignmentStage, issue: "stage.invalid" })),
    response_due_on: date(),
  },
  migrations: {},
});

export type EscalationAssignmentInput = {
  readonly stage: string;
  readonly responseDueOn: string;
};

export const EscalationAssignmentIssue = Schema.Struct({
  key: Schema.Literals(["stage", "responseDueOn"]),
  code: Schema.Literals([
    "stage.invalid",
    "response-date.invalid",
    "response-date.before-dispatch",
    "response-date.not-applicable",
  ]),
});
export type EscalationAssignmentIssue = typeof EscalationAssignmentIssue.Type;

export const validateEscalationAssignment = (
  input: EscalationAssignmentInput,
  sentOn: string,
): readonly EscalationAssignmentIssue[] => {
  const issues: EscalationAssignmentIssue[] = [];
  if (!Schema.is(AssignmentStage)(input.stage))
    issues.push({ key: "stage", code: "stage.invalid" });
  const due = input.responseDueOn.trim();
  if (due === "") return issues;
  if (input.stage === "not_escalation") {
    issues.push({ key: "responseDueOn", code: "response-date.not-applicable" });
    return issues;
  }
  if (!isCalendarDate(due)) issues.push({ key: "responseDueOn", code: "response-date.invalid" });
  else if (due < sentOn)
    issues.push({ key: "responseDueOn", code: "response-date.before-dispatch" });
  return issues;
};

export type EscalationAmbiguity =
  "ambiguous-receipt" | "ambiguous-assignment" | "responsible-contact" | "receipt-unconfirmed";

type ClassifiedReceipt = {
  readonly stage: EscalationStage;
  readonly responseDueOn?: CalendarDay | undefined;
};

export type EscalationEvidence = {
  readonly today: CalendarDay;
  readonly promiseDueOn?: CalendarDay | undefined;
  readonly receipt?:
    | {
        readonly sentOn: CalendarDay;
        readonly assignment?: ClassifiedReceipt | undefined;
      }
    | undefined;
  readonly ambiguity?: EscalationAmbiguity | undefined;
};

type Wait = {
  readonly kind: "wait";
  readonly until: CalendarDay;
  readonly anchor: "promise" | "reply" | "seven-days";
};

type NextStage = EscalationStage | "report";

type EscalationAssessment =
  | Wait
  | {
      readonly kind: "clarify";
      readonly reason: EscalationAmbiguity | "unassigned-receipt" | "reply-date";
    }
  | { readonly kind: "review" }
  | {
      readonly kind: "suggest";
      readonly stage: NextStage;
      readonly suggestedResponseDueOn?: CalendarDay;
    };

const nextAfter: Record<EscalationStage, NextStage> = {
  ask_for_date: "request_reply",
  request_reply: "formal_follow_up",
  formal_follow_up: "report",
};

const workDays = { request_reply: 14, formal_follow_up: 10 } as const;

const reviewedProposal = (
  today: CalendarDay,
  stage: NextStage,
  reviewed: boolean,
): EscalationAssessment => {
  if (!reviewed) return { kind: "review" };
  if (stage === "request_reply" || stage === "formal_follow_up") {
    return { kind: "suggest", stage, suggestedResponseDueOn: addDays(today, workDays[stage]) };
  }
  return { kind: "suggest", stage };
};

const responseWindow = (sentOn: CalendarDay, assignment: ClassifiedReceipt): Wait | undefined => {
  const response = assignment.responseDueOn;
  if (response !== undefined) {
    return isCalendarDate(response) && response >= sentOn
      ? { kind: "wait", anchor: "reply", until: response }
      : undefined;
  }
  return assignment.stage === "ask_for_date" && isCalendarDate(sentOn)
    ? { kind: "wait", anchor: "seven-days", until: addDays(sentOn, 7) }
    : undefined;
};

const assessReceipt = (
  today: CalendarDay,
  receipt: NonNullable<EscalationEvidence["receipt"]>,
  reviewed: boolean,
): EscalationAssessment => {
  const { sentOn, assignment } = receipt;
  if (assignment === undefined) return { kind: "clarify", reason: "unassigned-receipt" };
  const window = responseWindow(sentOn, assignment);
  if (window === undefined) return { kind: "clarify", reason: "reply-date" };
  const stillWaiting = window.anchor === "reply" ? today <= window.until : today < window.until;
  return stillWaiting ? window : reviewedProposal(today, nextAfter[assignment.stage], reviewed);
};

/** A read-only review of the known evidence; suggestions never perform or document a step. */
export const assessEscalation = (
  evidence: EscalationEvidence,
  reviewed: boolean,
): EscalationAssessment => {
  const { today, promiseDueOn, ambiguity, receipt } = evidence;
  if (promiseDueOn !== undefined && promiseDueOn >= today) {
    return { kind: "wait", anchor: "promise", until: promiseDueOn };
  }
  if (ambiguity !== undefined) return { kind: "clarify", reason: ambiguity };
  return receipt === undefined
    ? reviewedProposal(today, "ask_for_date", reviewed)
    : assessReceipt(today, receipt, reviewed);
};

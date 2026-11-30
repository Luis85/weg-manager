import { Schema } from "effect";
import { TEXT_MAX_LENGTH } from "../matters";
import {
  date,
  defineNoteType,
  isCalendarDate,
  lineOfText,
  parseRecordId,
  reference,
  required,
  text,
  utcMoment,
  type PartialValues,
} from "../notes";
import type { CalendarDay } from "../shell";
import { ESCALATION_STAGES } from "./escalation";

const Action = Schema.Literals(["weekly_approval", "acute_approval", "pause"]);
const Proposal = Schema.Literals([...ESCALATION_STAGES, "report"]);
const Digest = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/));
const Batch = Schema.String.check(
  Schema.makeFilter((value: string) => parseRecordId(value)?.type === "escalation-batch"),
);

export type EscalationProposalStage = typeof Proposal.Type;

/** A local, append-only decision about one matter's escalation. */
export const escalationDecisionType = defineNoteType({
  type: "escalation-decision",
  version: 1,
  folder: "Eskalationsentscheidungen",
  fields: {
    title: required(text({ schema: lineOfText(TEXT_MAX_LENGTH), issue: "title.invalid" })),
    community_id: required(reference("community")),
    matter_id: required(reference("matter")),
    action: required(text({ schema: Action, issue: "action.invalid" })),
    week_of: required(date()),
    recorded_at: required(text({ schema: utcMoment, issue: "recorded-at.invalid" })),
    batch_id: text({ schema: Batch, issue: "batch.invalid" }),
    stage: text({ schema: Proposal, issue: "stage.invalid" }),
    evidence_digest: text({ schema: Digest, issue: "evidence.invalid" }),
    reason: text(),
    resume_on: date(),
    dispatch_id: reference("dispatch"),
    suggested_reply_on: date(),
    supersedes_id: reference("escalation-decision"),
  },
  migrations: {},
});

export type EscalationPauseInput = { readonly reason: string; readonly resumeOn: string };

export const EscalationDecisionIssue = Schema.Struct({
  key: Schema.Literals(["reason", "resumeOn"]),
  code: Schema.Literals(["reason.required", "resume.invalid", "resume.not-future"]),
});
export type EscalationDecisionIssue = typeof EscalationDecisionIssue.Type;

export const validEscalationReason = (reason: string): boolean => reason.trim() !== "";

export const validateEscalationPause = (
  input: EscalationPauseInput,
  today: CalendarDay,
): readonly EscalationDecisionIssue[] => {
  const issues: EscalationDecisionIssue[] = [];
  if (!validEscalationReason(input.reason)) issues.push({ key: "reason", code: "reason.required" });
  if (!isCalendarDate(input.resumeOn)) issues.push({ key: "resumeOn", code: "resume.invalid" });
  else if (input.resumeOn <= today) issues.push({ key: "resumeOn", code: "resume.not-future" });
  return issues;
};

export type EscalationDecisionFields = typeof escalationDecisionType.fields;
type DecisionValues = PartialValues<EscalationDecisionFields>;

type HistoryRow = {
  readonly id: string | undefined;
  readonly values: DecisionValues;
};

/** The explicit chain supplies order even if two timestamps were the same or the clock moved. */
export const latestEscalationDecision = <T extends HistoryRow>(
  history: readonly T[],
): T | undefined => {
  const superseded = new Set(history.map((row) => row.values.supersedes_id));
  const heads = history.filter((row) => row.id !== undefined && !superseded.has(row.id));
  return heads.length === 1 ? heads[0] : undefined;
};

/** Older pre-pause reviews cannot become the active basis again. */
export const lastEscalationPause = <T extends HistoryRow>(history: readonly T[]): T | undefined => {
  const byId = new Map(history.map((row) => [row.id, row]));
  const seen = new Set<string | undefined>();
  let current = latestEscalationDecision(history);
  while (current !== undefined && !seen.has(current.id)) {
    if (current.values.action === "pause") return current;
    seen.add(current.id);
    const parent = current.values.supersedes_id;
    current = parent === undefined ? undefined : byId.get(parent);
  }
  return undefined;
};

export const isActiveEscalationPause = (
  { action, resume_on }: DecisionValues,
  today: CalendarDay,
): boolean => action === "pause" && (resume_on === undefined || today < resume_on);

export const isSameEscalationApproval = (
  decision: DecisionValues,
  {
    weekOf,
    stage,
    evidenceDigest,
  }: {
    readonly weekOf: CalendarDay;
    readonly stage: EscalationProposalStage;
    readonly evidenceDigest: string;
  },
): boolean =>
  (decision.action === "weekly_approval" || decision.action === "acute_approval") &&
  decision.week_of === weekOf &&
  decision.stage === stage &&
  decision.evidence_digest === evidenceDigest;

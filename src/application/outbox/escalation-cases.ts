import { UNKNOWN_SOURCE } from "../../domain/matters";
import type { Frontmatter } from "../../domain/notes";
import {
  isActiveManagerPromise,
  isEscalationReceipt,
  isManagementContact,
  validateEscalationAssignment,
  type EscalationAmbiguity,
  type EscalationEvidence,
} from "../../domain/outbox";
import type { CalendarDay } from "../../domain/shell";
import type { Contact } from "../contacts";
import type { Matter, Source } from "../matters";
import type { Dispatch, DispatchCorrection } from "./dispatch-records";
import type { EscalationAssignment } from "./escalation-assignments";

type EscalationGap =
  | "unknown-matter-source"
  | "no-linked-sources"
  | "undated-source"
  | "unassigned-sources"
  | "receipt-unconfirmed"
  | "unconfirmed-promise-date"
  | "responsible-contact-unconfirmed";

type ReviewRecord = {
  readonly path: string;
  readonly frontmatter: Frontmatter;
  readonly withBody: boolean;
};

type CaseNotes = readonly {
  readonly path: string;
  readonly frontmatter: Frontmatter;
}[];

export type EscalationCase = {
  readonly matter: Matter;
  readonly dispatches: readonly Dispatch[];
  readonly dispatch?: Dispatch | undefined;
  readonly assignments: readonly EscalationAssignment[];
  readonly assignment?: EscalationAssignment | undefined;
  readonly sources: readonly Source[];
  readonly corrections: readonly DispatchCorrection[];
  readonly gaps: readonly EscalationGap[];
  readonly evidence: EscalationEvidence;
  readonly evidenceKey: string;
  readonly reviewRecords: readonly ReviewRecord[];
};

type Inputs = {
  readonly matters: readonly Matter[];
  readonly dispatches: readonly Dispatch[];
  readonly assignments: readonly EscalationAssignment[];
  readonly sources: readonly Source[];
  readonly contacts: readonly Contact[];
  readonly corrections?: readonly DispatchCorrection[];
  readonly today: CalendarDay;
};

const groupBy = <T>(rows: readonly T[], keys: (row: T) => readonly string[]) => {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    for (const id of new Set(keys(row))) {
      const list = grouped.get(id);
      if (list === undefined) grouped.set(id, [row]);
      else list.push(row);
    }
  }
  return grouped;
};

const reference = (id: string | undefined) => (id === undefined ? [] : [id]);

const receiptMatterIds = (receipt: Dispatch): readonly string[] => {
  const raw = receipt.frontmatter["matter_ids"];
  if (typeof raw === "string") return [raw];
  return Array.isArray(raw)
    ? raw.filter((entry): entry is string => typeof entry === "string")
    : [];
};

const caseIndex = (input: Inputs) => ({
  contacts: new Map(input.contacts.map((each) => [each.id, each])),
  dispatches: groupBy(input.dispatches, receiptMatterIds),
  assignments: groupBy(input.assignments, (each) => reference(each.values.matter_id)),
  sources: groupBy(input.sources, (each) => each.values.matter_ids ?? []),
  unassignedSources: groupBy(input.sources, (each) =>
    (each.values.matter_ids?.length ?? 0) === 0 ? reference(each.values.community_id) : [],
  ),
  corrections: groupBy(input.corrections ?? [], (each) => reference(each.values.dispatch_id)),
  today: input.today,
});

type CaseIndex = ReturnType<typeof caseIndex>;

const readableEvidence = (row: {
  readonly editable: boolean;
  readonly issues: readonly { readonly code: string }[];
}): boolean => row.editable && row.issues.every((issue) => issue.code === "reference.missing");

const eligibleDispatches = (
  dispatches: readonly Dispatch[],
  matter: Matter,
  matterId: string,
  day: CalendarDay,
) =>
  dispatches
    .filter(
      (each) =>
        each.id !== undefined &&
        readableEvidence(each) &&
        isEscalationReceipt(each.values, matterId, matter.values, day),
    )
    .toSorted((a, b) => (b.values.sent_on ?? "").localeCompare(a.values.sent_on ?? ""));

const classified = (row: EscalationAssignment, dispatch: Dispatch): boolean => {
  const { stage, community_id, response_due_on } = row.values;
  const day = dispatch.values.sent_on;
  if (row.id === undefined || stage === undefined || day === undefined) return false;
  return (
    community_id === dispatch.values.community_id &&
    readableEvidence(row) &&
    validateEscalationAssignment({ stage, responseDueOn: response_due_on ?? "" }, day).length === 0
  );
};

const classifiedReceipt = (dispatch: Dispatch, assignments: readonly EscalationAssignment[]) => {
  const matches = assignments.filter((each) => each.values.dispatch_id === dispatch.id);
  const first = matches[0];
  const valid = matches.length === 1 && first !== undefined && classified(first, dispatch);
  return {
    dispatch,
    assignment: valid ? first : undefined,
    ambiguous: matches.length > 0 && !valid,
  };
};

const chooseLatest = (
  dispatches: readonly Dispatch[],
  assignments: readonly EscalationAssignment[],
): Pick<EscalationCase, "dispatch" | "assignment"> &
  Pick<EscalationEvidence, "receipt" | "ambiguity"> => {
  const applicable = dispatches
    .map((dispatch) => classifiedReceipt(dispatch, assignments))
    .filter((item) => item.assignment?.values.stage !== "not_escalation");
  const [first, second] = applicable;
  const sentOn = first?.dispatch.values.sent_on;
  if (first === undefined || sentOn === undefined) return {};
  if (second?.dispatch.values.sent_on === sentOn) return { ambiguity: "ambiguous-receipt" };
  const { dispatch, assignment } = first;
  if (first.ambiguous) return { dispatch, ambiguity: "ambiguous-assignment" };
  const stage = assignment?.values.stage;
  const classification =
    stage === undefined || stage === "not_escalation"
      ? undefined
      : { stage, responseDueOn: assignment?.values.response_due_on };
  return { dispatch, assignment, receipt: { sentOn, assignment: classification } };
};

const scopedActualReceipts = (
  dispatches: readonly Dispatch[],
  matter: Matter,
): readonly Dispatch[] =>
  dispatches.filter(
    ({ frontmatter }) =>
      frontmatter["community_id"] === matter.values.community_id &&
      frontmatter["recipient_id"] === matter.values.responsible_id &&
      ((frontmatter["message_bundle_id"] ?? undefined) !== undefined ||
        (frontmatter["owner_information_id"] ?? undefined) === undefined),
  );

const sinceAcceptedDate = (
  dispatches: readonly Dispatch[],
  acceptedOn: CalendarDay | undefined,
): readonly Dispatch[] =>
  acceptedOn === undefined
    ? dispatches
    : dispatches.filter((dispatch) => (dispatch.values.sent_on ?? "") > acceptedOn);

const unconfirmedReceipt = (
  dispatches: readonly Dispatch[],
  usable: readonly Dispatch[],
  latestDay: CalendarDay | undefined,
): boolean => {
  const accepted = new Set(usable.map((row) => row.path));
  return dispatches.some((row) => {
    const day = row.values.sent_on;
    return (
      !accepted.has(row.path) && (day === undefined || latestDay === undefined || day >= latestDay)
    );
  });
};

const gapsOf = (
  matter: Matter,
  sources: readonly Source[],
  unassignedSources: readonly Source[],
  evidence: EscalationEvidence,
) => {
  const gaps: (EscalationGap | undefined)[] = [
    matter.values.source === undefined || matter.values.source === UNKNOWN_SOURCE
      ? "unknown-matter-source"
      : undefined,
    sources.length === 0 ? "no-linked-sources" : undefined,
    sources.some((each) => each.values.received_on === undefined) ? "undated-source" : undefined,
    evidence.promiseDueOn === undefined ? "unconfirmed-promise-date" : undefined,
    evidence.ambiguity === "responsible-contact" ? "responsible-contact-unconfirmed" : undefined,
    evidence.ambiguity === "receipt-unconfirmed" ? "receipt-unconfirmed" : undefined,
    unassignedSources.length > 0 ? "unassigned-sources" : undefined,
  ];
  return gaps.filter((gap) => gap !== undefined);
};

const mark = (row: {
  readonly id: string | undefined;
  readonly path: string;
  readonly values: unknown;
  readonly editable: boolean;
  readonly issues: unknown;
}) => [row.id, row.path, row.values, row.editable, row.issues];

const clarification = (
  managerKnown: boolean,
  outstanding: boolean,
  ambiguous: EscalationAmbiguity | undefined,
): EscalationAmbiguity | undefined => {
  if (!managerKnown) return "responsible-contact";
  return outstanding ? "receipt-unconfirmed" : ambiguous;
};

const evidenceFor = (
  matter: Matter,
  day: CalendarDay,
  latest: ReturnType<typeof chooseLatest>,
  managerKnown: boolean,
  outstanding: boolean,
): EscalationEvidence => ({
  today: day,
  promiseDueOn: matter.values.due_checked === "confirmed" ? matter.values.due_on : undefined,
  receipt: latest.receipt,
  ambiguity: clarification(managerKnown, outstanding, latest.ambiguity),
});

const reviewRecords = (withBody: CaseNotes, metadata: CaseNotes): readonly ReviewRecord[] => {
  const known = new Map<string, ReviewRecord>();
  for (const { path, frontmatter } of metadata)
    known.set(path, { path, frontmatter, withBody: false });
  for (const { path, frontmatter } of withBody)
    known.set(path, { path, frontmatter, withBody: true });
  return [...known.values()].toSorted((a, b) => a.path.localeCompare(b.path));
};

const rowsFor = <T>(
  byId: ReadonlyMap<string, readonly T[]>,
  id: string | undefined,
): readonly T[] => byId.get(id ?? "") ?? [];

const caseFor = (
  matter: Matter,
  matterId: string,
  communityId: string,
  index: CaseIndex,
): EscalationCase => {
  const contact = index.contacts.get(matter.values.responsible_id);
  const managerKnown =
    contact !== undefined &&
    readableEvidence(contact) &&
    isManagementContact(contact.values, communityId);
  const knownDispatches = scopedActualReceipts(rowsFor(index.dispatches, matterId), matter);
  const dispatches = managerKnown
    ? eligibleDispatches(knownDispatches, matter, matterId, index.today)
    : [];
  const assigned = rowsFor(index.assignments, matterId);
  const actualIds = new Set(dispatches.map((each) => each.id));
  const assignments = assigned.filter((each) => actualIds.has(each.values.dispatch_id));
  const acceptedOn = matter.values.reply_date_accepted_on;
  const currentDispatches = sinceAcceptedDate(dispatches, acceptedOn);
  const latest = chooseLatest(currentDispatches, assignments);
  const corrections = dispatches.flatMap((each) =>
    rowsFor(index.corrections, each.id).filter(
      (row) => row.values.community_id === communityId && readableEvidence(row),
    ),
  );
  const sources = rowsFor(index.sources, matterId).filter(
    (each) => each.values.community_id === communityId,
  );
  const unassignedSources = rowsFor(index.unassignedSources, communityId);
  const outstanding = unconfirmedReceipt(
    sinceAcceptedDate(knownDispatches, acceptedOn),
    currentDispatches,
    latest.dispatch?.values.sent_on,
  );
  const evidence = evidenceFor(matter, index.today, latest, managerKnown, outstanding);
  const gaps = gapsOf(matter, sources, unassignedSources, evidence);
  const evidenceKey = JSON.stringify([
    index.today,
    mark(matter),
    contact === undefined ? undefined : mark(contact),
    knownDispatches.map(mark),
    assignments.map(mark),
    sources.map(mark),
    corrections.map(mark),
    unassignedSources.map(mark),
    evidence,
    gaps,
  ]);
  return {
    matter,
    dispatches,
    dispatch: latest.dispatch,
    assignments: assignments.filter((row) => row.values.community_id === communityId),
    assignment: latest.assignment,
    sources,
    corrections,
    evidence,
    evidenceKey,
    reviewRecords: reviewRecords(
      [matter, ...sources, ...unassignedSources],
      [
        ...(contact === undefined ? [] : [contact]),
        ...knownDispatches,
        ...assignments,
        ...corrections,
      ],
    ),
    gaps,
  };
};

/** Scopes the immutable dispatch history and available sources for each active management promise. */
export const escalationCases = (input: Inputs): readonly EscalationCase[] => {
  const index = caseIndex(input);
  return input.matters.flatMap((matter) => {
    const communityId = matter.values.community_id;
    return matter.editable &&
      matter.id !== undefined &&
      communityId !== undefined &&
      isActiveManagerPromise(matter.values)
      ? [caseFor(matter, matter.id, communityId, index)]
      : [];
  });
};

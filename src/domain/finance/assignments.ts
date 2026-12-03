import { parseRecordId } from "../notes";

export const ASSIGNMENTS = ["additional", "included", "unclear"] as const;
export type Assignment = (typeof ASSIGNMENTS)[number];

export const assignmentEntry = (postingId: string, basis: string, assignment: Assignment) =>
  `${postingId}|${basis}|${assignment}`;

const isAssignment = (value: string | undefined): value is Assignment =>
  ASSIGNMENTS.some((item) => item === value);

const parseAssignment = (entry: string) => {
  const [postingId, basis, assignment, extra] = entry.split("|");
  if (parseRecordId(postingId)?.type !== "cost-posting" || extra !== undefined) return undefined;
  if (basis === undefined || !/^[0-9a-f]{64}$/u.test(basis) || !isAssignment(assignment)) {
    return undefined;
  }
  return { postingId, basis, assignment };
};

export const validAssignmentHistory = (entries: readonly string[]): boolean =>
  entries.every((entry) => parseAssignment(entry) !== undefined);

/** A review for a changed basis cannot revive an earlier decision on the same posting. */
export const reviewedAssignment = (
  entries: readonly string[] | undefined,
  postingId: string,
  basis: string,
): Assignment | undefined => {
  if (entries === undefined || !validAssignmentHistory(entries)) return undefined;
  const latest = entries.findLast((entry) => entry.startsWith(`${postingId}|`));
  if (latest === undefined) return undefined;
  const review = parseAssignment(latest);
  return review?.basis === basis ? review.assignment : undefined;
};

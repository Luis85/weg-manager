import { Effect } from "effect";
import {
  communityValues,
  duplicateShortCodes,
  setupCommunityFileName,
  setupCommunityProposal,
  validateCommunity,
  type CommunityFieldIssue,
  type CommunityInput,
} from "../../domain/communities";
import { clashKey } from "../../domain/notes";
import { VaultFiles, sha256 } from "../notes";
import { Messages } from "../shell";
import { SetupReviewChangedError } from "./errors";
import { setupCreated, type SetupCreated, type SetupReview, type SetupRow } from "./setup-state";
import { readSetupVault, type SetupVault } from "./setup-vault";

const encoded = new TextEncoder();
const nameTaken = { key: "name", code: "name.taken" } as const;

const keyOf = (name: string) => clashKey(name.trim());

const proposedFrom = (rows: readonly SetupRow[]) => rows.map(({ input }) => communityValues(input));

/** Suggests free codes and colours using the currently visible vault and the other draft rows. */
export const proposeSetupCommunity = (
  input: Pick<CommunityInput, "name" | "kind">,
  rows: readonly SetupRow[],
) =>
  Effect.gen(function* () {
    const vault = yield* readSetupVault("proposal");
    const { communities } = yield* Messages;
    return setupCommunityProposal(
      input,
      [...vault.communities, ...proposedFrom(rows)],
      communities.builtInKinds,
    );
  });

type ReviewedRow = {
  readonly key: number;
  readonly issues: readonly CommunityFieldIssue[];
  readonly path: string;
};

const collidesByName = (
  input: CommunityInput,
  others: readonly { readonly name?: string | undefined }[],
): boolean => {
  const name = keyOf(input.name);
  const file = clashKey(setupCommunityFileName(input));
  return others.some(({ name: other }) =>
    other === undefined
      ? false
      : keyOf(other) === name ||
        clashKey(
          setupCommunityFileName({
            name: other,
            short_code: "",
          }),
        ) === file,
  );
};

const reviewRow = (
  row: SetupRow,
  others: readonly SetupRow[],
  { folder, communities }: SetupVault,
) =>
  Effect.gen(function* () {
    const { input, key } = row;
    const competing = [...communities, ...proposedFrom(others)];
    const issues = validateCommunity(input, { others: competing });
    const file = setupCommunityFileName(input);
    const path = `${folder}/${file}.md`;
    if (issues.some((issue) => issue.key === "name")) return { key, issues, path };
    const status = yield* VaultFiles.use((vault) => vault.restoreTarget(path));
    const occupied = status !== "missing" || collidesByName(input, competing);
    return { key, issues: occupied ? [nameTaken, ...issues] : issues, path } satisfies ReviewedRow;
  });

const reviewRows = (rows: readonly SetupRow[], snapshot: SetupVault) =>
  Effect.forEach(
    rows,
    (row) =>
      reviewRow(
        row,
        rows.filter((other) => other !== row),
        snapshot,
      ),
    { concurrency: 4 },
  );

const savedRowsStillPresent = (saved: readonly SetupCreated[], vault: SetupVault) => {
  const repeatedCodes = duplicateShortCodes(vault.communities);
  return saved.every(({ id }) => {
    const matches = vault.communities.filter((community) => community.id === id);
    const community = matches[0];
    return (
      matches.length === 1 &&
      community?.selectable === true &&
      !repeatedCodes.has(community.short_code ?? "")
    );
  });
};

/** A read-only review of the entire batch, tied to the current vault and exact input. */
export const reviewSetup = (rows: readonly SetupRow[]) =>
  Effect.gen(function* () {
    const copy = rows.map(({ key, input }) => ({ key, input: { ...input } }));
    const written = yield* setupCreated;
    const snapshot = yield* readSetupVault("review");
    if (!savedRowsStillPresent(written, snapshot)) {
      return yield* Effect.fail(new SetupReviewChangedError());
    }
    const saved = new Set(written.map(({ key }) => key));
    const reviewed = yield* reviewRows(
      copy.filter(({ key }) => !saved.has(key)),
      snapshot,
    );
    const issues = reviewed.flatMap(({ key, issues: rowIssues }) =>
      rowIssues.map((issue) => ({ key, issue })),
    );
    const contents = JSON.stringify({ copy, snapshot, reviewed });
    const fingerprint = yield* sha256(encoded.encode(contents));
    return { rows: copy, folder: snapshot.folder, issues, fingerprint } satisfies SetupReview;
  });

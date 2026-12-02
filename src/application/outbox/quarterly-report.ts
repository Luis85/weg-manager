import { Effect } from "effect";
import { formatOutput, validQuarterlyContent, type OutputSection } from "../../domain/outbox";
import { withOriginalRetentionPermit } from "../matters";
import { sha256, VaultFiles } from "../notes";
import { SettingsService } from "../shell";
import { quarterlyReportLabels } from "./i18n/quarterly-report-labels";
import { invalidOutput } from "./output-preview";
import { quarterlyBasis, type QuarterlyFact } from "./quarterly-facts";

export type { QuarterlyFact } from "./quarterly-facts";

export type QuarterlyReportRequest = {
  readonly communityId: string;
  readonly year: number;
  readonly quarter: number;
  readonly factIds: readonly string[];
  readonly german: string;
  readonly english: string;
};

export type QuarterlyReportPreview = {
  readonly request: QuarterlyReportRequest;
  readonly facts: readonly QuarterlyFact[];
  readonly text: string;
  readonly basisHash: string;
};

type QuarterlyReviews = {
  readonly de: boolean;
  readonly en: boolean;
  readonly basisHash: string;
};

export const readQuarterlyFacts = (communityId: string, year: number, quarter: number) =>
  Effect.map(quarterlyBasis(communityId, year, quarter), ({ facts }) => ({
    facts: facts.map(({ fact }) => fact),
  }));

type Basis = Effect.Success<ReturnType<typeof quarterlyBasis>>;
const { de, en } = quarterlyReportLabels;
const bilingual = (key: keyof typeof de) => `${de[key]} / ${en[key]}`;
const quarterlyLabels = {
  title: bilingual("title"),
  community: bilingual("community"),
  recipient: bilingual("recipient"),
  asOf: bilingual("quarter"),
};

const formatReport = (
  basis: Basis,
  request: QuarterlyReportRequest,
  facts: readonly QuarterlyFact[],
) => {
  const sections: OutputSection[] = [
    { id: "de", label: de.language, text: request.german },
    { id: "en", label: en.language, text: request.english },
    {
      id: "facts",
      label: bilingual("facts"),
      text: facts
        .map(
          ({ occurredOn, carryover, text }) =>
            `${occurredOn}${carryover ? ` · ${bilingual("carryover")}` : ""}\n${text}`,
        )
        .join("\n\n"),
    },
  ];
  return formatOutput(
    {
      communityLabel: basis.name,
      recipientLabel: bilingual("owners"),
      asOf: basis.period,
      sections,
    },
    quarterlyLabels,
  );
};

const stableSelection = (input: QuarterlyReportRequest): QuarterlyReportRequest => ({
  communityId: input.communityId,
  year: input.year,
  quarter: input.quarter,
  factIds: [...input.factIds],
  german: input.german.trim(),
  english: input.english.trim(),
});

const utf8 = new TextEncoder();

const reviewedReport = (input: QuarterlyReportRequest) =>
  Effect.gen(function* () {
    const request = stableSelection(input);
    if (!validQuarterlyContent(request)) return yield* Effect.fail(invalidOutput("selection"));
    const basis = yield* quarterlyBasis(request.communityId, request.year, request.quarter);
    const ids = new Set(request.factIds);
    const selected = basis.facts.filter(({ fact }) => ids.has(fact.id));
    if (selected.length !== request.factIds.length)
      return yield* Effect.fail(invalidOutput("selection"));
    const facts = selected.map(({ fact }) => fact);
    const text = formatReport(basis, request, facts);
    const fileName = `${de.title} ${basis.code} ${basis.period}.md`;
    const basisHash = yield* sha256(
      utf8.encode(JSON.stringify({ request, selected, text, fileName })),
    );
    const preview: QuarterlyReportPreview = { request, facts, text, basisHash };
    return { fileName, preview };
  });

export const previewQuarterlyReport = (request: QuarterlyReportRequest) =>
  Effect.map(reviewedReport(request), ({ preview }) => preview);

/** Only explicitly checked editions of the same, still-current rendered report reach the vault. */
export const saveQuarterlyReport = (shown: QuarterlyReportPreview, reviews: QuarterlyReviews) =>
  Effect.gen(function* () {
    if (reviews.de !== true || reviews.en !== true || reviews.basisHash !== shown.basisHash)
      return yield* Effect.fail(invalidOutput("unreviewed"));
    const { rootFolder } = yield* (yield* SettingsService).current;
    const { fileName, preview } = yield* reviewedReport(shown.request).pipe(
      Effect.catchTag("InvalidOutputError", () => Effect.fail(invalidOutput("stale"))),
    );
    if (shown.basisHash !== preview.basisHash || shown.text !== preview.text)
      return yield* Effect.fail(invalidOutput("stale"));
    const path = yield* VaultFiles.use((vault) =>
      vault.write(`${rootFolder}/Berichte`, fileName, utf8.encode(preview.text)),
    );
    return { path };
  }).pipe(withOriginalRetentionPermit);

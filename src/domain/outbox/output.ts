import { Schema } from "effect";
import {
  date,
  defineNoteType,
  lineOfText,
  list,
  parseRecordId,
  reference,
  references,
  required,
  text,
  utcMoment,
} from "../notes";

const Audience = Schema.Literals(["manager", "owners", "deputy"]);

export type OutputAudience =
  { readonly kind: "manager" | "deputy"; readonly contactId: string } | { readonly kind: "owners" };

export type OutputScope = {
  readonly anchorId: string;
  readonly audience: OutputAudience;
  readonly matterIds: readonly string[];
};

export type OutputRequest = OutputScope & {
  readonly sectionIds: readonly string[];
  readonly attachmentPaths: readonly string[];
};

export type OutputSection = {
  readonly id: string;
  readonly label: string;
  readonly text: string;
  readonly proof?: string;
};

export type OutputAttachment = {
  readonly path: string;
  readonly name: string;
  readonly proof: string;
};

const uniqueSelection = (entries: readonly string[]): boolean =>
  new Set(entries).size === entries.length && entries.every((entry) => entry.trim() !== "");

const validAudience = (audience: OutputAudience): boolean => {
  if (!Schema.is(Audience)(audience.kind)) return false;
  return audience.kind === "owners" || parseRecordId(audience.contactId)?.type === "contact";
};

const validMatters = ({ anchorId, matterIds }: OutputScope): boolean =>
  matterIds.includes(anchorId) &&
  uniqueSelection(matterIds) &&
  matterIds.every((id) => parseRecordId(id)?.type === "matter");

export const validOutputRequest = (request: OutputRequest): boolean =>
  validAudience(request.audience) &&
  validMatters(request) &&
  request.sectionIds.length + request.attachmentPaths.length > 0 &&
  uniqueSelection(request.sectionIds) &&
  uniqueSelection(request.attachmentPaths);

const uniqueList = Schema.Array(Schema.String).check(Schema.makeFilter(uniqueSelection));
const matters = references("matter");

export const outputType = defineNoteType({
  type: "output",
  version: 1,
  folder: "Ausgabestände",
  fields: {
    title: required(text({ schema: lineOfText(100) })),
    community_id: required(reference("community")),
    audience: required(text({ schema: Audience })),
    recipient_id: reference("contact"),
    recipient_label: required(text({ schema: lineOfText(200) })),
    as_of: required(date()),
    anchor_matter_id: required(reference("matter")),
    matter_ids: required({
      ...matters,
      schema: matters.schema.check(
        Schema.makeFilter((entries) => entries.length > 0 && uniqueSelection(entries)),
      ),
    }),
    section_ids: list({ schema: uniqueList }),
    attachment_paths: list({ schema: uniqueList }),
    basis_hash: required(text({ schema: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)) })),
    reviewed_at: required(text({ schema: utcMoment })),
  },
  migrations: {},
});

type OutputCopy = {
  readonly communityLabel: string;
  readonly recipientLabel: string;
  readonly asOf: string;
  readonly sections: readonly OutputSection[];
};

type OutputLabels = {
  readonly title: string;
  readonly community: string;
  readonly recipient: string;
  readonly asOf: string;
};

/** A fence without a language keeps all reviewed text literal and prevents Markdown embeds. */
export const formatOutput = (output: OutputCopy, labels: OutputLabels): string => {
  const header = [
    labels.title,
    `${labels.community}: ${output.communityLabel}`,
    `${labels.recipient}: ${output.recipientLabel}`,
    `${labels.asOf}: ${output.asOf}`,
  ].join("\n");
  const sections = output.sections.map(({ label, text: body }) => `${label}\n${body}`);
  const literal = [header, ...sections].join("\n\n").replace(/\r\n?/g, "\n");
  let length = 3;
  for (const [run] of literal.matchAll(/`+/g)) length = Math.max(length, run.length + 1);
  const fence = "`".repeat(length);
  return `${fence}\n${literal}\n${fence}\n`;
};

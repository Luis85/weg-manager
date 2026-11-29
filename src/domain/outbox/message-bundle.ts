import { Schema } from "effect";
import { TEXT_MAX_LENGTH } from "../matters";
import { defineNoteType, lineOfText, list, references, reference, required, text } from "../notes";

const Occasion = lineOfText(TEXT_MAX_LENGTH);
const Language = Schema.Literals(["de", "en"]);
const drafts = references("message-draft");
const matters = references("matter");

export type BundleLanguage = typeof Language.Type;

export type BoardProfile = {
  readonly board_name?: string | undefined;
  readonly board_role?: string | undefined;
  readonly closing_de?: string | undefined;
  readonly closing_en?: string | undefined;
};

export type MessageBundleInput = {
  readonly communityId: string;
  readonly recipientId: string;
  readonly occasion: string;
  readonly draftIds: readonly string[];
  readonly language?: BundleLanguage | undefined;
};

/** A manually assembled, unsent message with independent copies of the selected text and profile. */
export const messageBundleType = defineNoteType({
  type: "message-bundle",
  version: 1,
  folder: "Nachrichtenbündel",
  fields: {
    title: required(text({ schema: Occasion, issue: "title.invalid" })),
    community_id: required(reference("community")),
    recipient_id: required(reference("contact")),
    draft_ids: required({ ...drafts, schema: drafts.schema.check(Schema.isMinLength(1)) }),
    matter_ids: required({ ...matters, schema: matters.schema.check(Schema.isMinLength(1)) }),
    language: required(text({ schema: Language, issue: "language.unknown" })),
    board_name: text(),
    board_role: text(),
    closing_de: text(),
    closing_en: text(),
    attachment_paths: list(),
  },
  migrations: {},
});

export const validateMessageBundleInput = ({
  occasion,
  draftIds,
}: Pick<MessageBundleInput, "occasion" | "draftIds">) => ({
  ...(Schema.is(Occasion)(occasion.trim()) ? {} : { occasion: "occasion" as const }),
  ...(draftIds.length > 0 && new Set(draftIds).size === draftIds.length
    ? {}
    : { draftIds: "selection" as const }),
});

/** Concatenates only the selected message text and the optional closing for the chosen output. */
export const assembleMessageBundle = (
  snippets: readonly string[],
  profile: BoardProfile,
  language: BundleLanguage,
): string => {
  const closing = [
    language === "de" ? profile.closing_de : profile.closing_en,
    profile.board_name,
    profile.board_role,
  ];
  const signature = closing.flatMap((line) => line?.trim() || []).join("\n");
  return [...snippets, signature]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n\n");
};

export const messageBundleAttachmentText = (paths: readonly string[]): string =>
  paths.map((path) => path.slice(path.lastIndexOf("/") + 1)).join("\n");

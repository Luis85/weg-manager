import { defineNoteType, reference, references, required, text, utcMoment } from "../notes";

export const CHAT_MAX_SELECTION = 5;
export const CHAT_MAX_HISTORY = 10;
export const CHAT_MAX_ANSWER = 12_000;

/** Multi-line user-authored text, with the same bound in the form and the use case. */
export const validChatPrompt = (value: string): boolean => {
  const length = value.trim().length;
  return length > 0 && length <= 4_000;
};

/** An explicitly saved, local Markdown transcript (DV-25). */
export const conversationType = defineNoteType({
  type: "conversation",
  version: 1,
  folder: "KI-Gespräche",
  fields: {
    community_id: required(reference("community")),
    created_at: required(text({ schema: utcMoment })),
    matter_ids: references("matter"),
    source_ids: references("source"),
  },
  migrations: {},
});

import type { BoardProfile, BundleLanguage, MessageBundleInput } from "../../domain/outbox";

export type OutboxCandidate = {
  readonly id: string;
  readonly path: string;
  readonly title: string;
  readonly communityId: string;
  readonly communityLabel: string;
  readonly recipientId: string;
  readonly recipientLabel: string;
  readonly matterIds: readonly string[];
  readonly language: BundleLanguage;
};

export type BundleAttachment = {
  readonly path: string;
  readonly name: string;
  readonly sourceId: string;
  readonly proof?: string;
  readonly disclosure?: "unreviewed" | "private" | "internal" | "stale";
};

export type MessageBundlePreview = {
  readonly id: string;
  readonly input: MessageBundleInput;
  readonly items: readonly (OutboxCandidate & { readonly text: string })[];
  readonly attachments: readonly BundleAttachment[];
  readonly profile: BoardProfile;
  readonly language: BundleLanguage;
  readonly text: string;
};

export type FollowUpArtifact = {
  readonly path: string;
  readonly title?: string;
  readonly kind: "todo" | "message";
  readonly state?: "current" | "needs-review" | "superseded";
};

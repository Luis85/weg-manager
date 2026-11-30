import type { Matter } from "../../application/matters";

export type ReactionIntent = {
  readonly matter: Matter;
  readonly trigger: HTMLElement;
};

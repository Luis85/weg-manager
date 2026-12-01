import type { Source, TextRemovalTarget } from "../../application/matters";

export type RetentionTarget =
  TextRemovalTarget | { readonly kind: "original"; readonly source: Source; readonly path: string };

export type PrivateTextSelection = { readonly start: number; readonly end: number };

export type RetentionIntent = { readonly target: RetentionTarget; readonly opener: HTMLElement };

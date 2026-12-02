import { clashKey, recordFileName } from "../notes";
import type { KindPair } from "./kinds";
import {
  firstFreeColor,
  normalizeShortCode,
  type CommunityInput,
  type OtherCommunity,
} from "./rules";

const codeFromName = (name: string): string => {
  const words =
    name
      .normalize("NFKD")
      .toUpperCase()
      .replace(/\p{M}/gu, "")
      .match(/[A-Z0-9]+/g) ?? [];
  const initials = words
    .map((word) => word.charAt(0))
    .join("")
    .slice(0, 5);
  return initials.length >= 2 ? initials : (words[0] ?? "WEG").slice(0, 3).padEnd(2, "X");
};

const availableCode = (name: string, others: readonly OtherCommunity[]): string => {
  const used = new Set(others.map(({ short_code }) => normalizeShortCode(short_code ?? "")));
  const base = codeFromName(name);
  if (!used.has(base)) return base;
  for (let number = 2; number <= used.size + 1; number += 1) {
    const suffix = String(number);
    if (suffix.length > 5) break;
    const variant = `${base.slice(0, 5 - suffix.length)}${suffix}`;
    if (!used.has(variant)) return variant;
  }
  return "";
};

/** Suggested review values depend on existing and already entered communities. */
export const setupCommunityProposal = (
  input: Pick<CommunityInput, "name" | "kind">,
  others: readonly OtherCommunity[],
  kinds: readonly KindPair[],
): CommunityInput => {
  const kind = clashKey(input.kind.trim());
  const units = kinds.find((pair) => clashKey(pair.kind) === kind)?.unit_label;
  return {
    ...input,
    short_code: availableCode(input.name, others),
    color: firstFreeColor(others) ?? "",
    unit_label: units ?? kinds[0]?.unit_label ?? "",
  };
};

/** The exact file name reserved when the board reviews a row of the setup. */
export const setupCommunityFileName = (
  input: Pick<CommunityInput, "name" | "short_code">,
): string => recordFileName(input.name.trim(), normalizeShortCode(input.short_code));

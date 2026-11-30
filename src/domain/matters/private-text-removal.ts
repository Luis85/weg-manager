export type TextSelection = { readonly start: number; readonly end: number };

/** The newline and UTF-16 coordinate system used by a textarea. */
export const selectionText = (raw: string): string => raw.replace(/\r\n?/g, "\n");

const splitsSurrogate = (text: string, offset: number): boolean =>
  (text.codePointAt(offset - 1) ?? 0) > 0xffff;

const validSelection = (text: string, { start, end }: TextSelection): boolean =>
  Number.isSafeInteger(start) &&
  Number.isSafeInteger(end) &&
  start >= 0 &&
  start < end &&
  end <= text.length &&
  !splitsSurrogate(text, start) &&
  !splitsSurrogate(text, end);

const rawOffset = (raw: string, visibleOffset: number): number => {
  let offset = 0;
  for (let index = 0; index < visibleOffset; index += 1) {
    offset += raw.startsWith("\r\n", offset) ? 2 : 1;
  }
  return offset;
};

/** Removes exactly a chosen textarea range without normalizing the rest of the stored text. */
export const removeTextSelection = (raw: string, selection: TextSelection): string | undefined =>
  validSelection(selectionText(raw), selection)
    ? raw.slice(0, rawOffset(raw, selection.start)) + raw.slice(rawOffset(raw, selection.end))
    : undefined;

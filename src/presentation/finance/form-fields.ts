import type { MovementRow, PostingRow } from "../../application/finance";
import { euroText } from "../../domain/finance";

export type EntryAction =
  | { kind: "posting"; previous?: PostingRow }
  | { kind: "payment"; posting: PostingRow; correction?: MovementRow }
  | { kind: "review" | "cancel" | "resolve"; posting: PostingRow; movement: MovementRow };

export type Option = { readonly value: string; readonly label: string };
export type Draft = Readonly<Record<string, string>>;
type FieldProps = {
  readonly options?: readonly Option[];
  readonly type?: "text" | "date";
  readonly required?: boolean;
  readonly requiredWhen?: (values: Draft) => boolean;
  readonly help?: string;
};
export const inputField = (name: string, id: string, label: string, props: FieldProps = {}) => ({
  name,
  id,
  label,
  ...props,
});
export type InputField = ReturnType<typeof inputField>;

export const enumOptions = (values: Readonly<Record<string, string>>): Option[] =>
  Object.entries(values).map(([value, label]) => ({ value, label }));

export const moneyInput = (cents: number | undefined) =>
  cents === undefined ? "" : euroText(cents);

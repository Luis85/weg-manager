import { useForm } from "@tanstack/vue-form";
import { recordDispatch, type DispatchPreview } from "../../application/outbox";
import { today, todayChanges } from "../../application/shell";
import { validateDispatchInput, type DispatchInput } from "../../domain/outbox";
import { useCommand, useMessages, useStream } from "../shell";

export const useDispatchForm = (
  preview: DispatchPreview,
  saved: (id: string) => void,
  invalid: () => void,
) => {
  const t = useMessages().outbox.dispatch;
  const currentDay = useStream(today, todayChanges);
  const command = useCommand(recordDispatch);
  const defaultValues: DispatchInput = {
    sentOn: preview.defaultDate,
    channel: "",
    recipientConfirmed: false,
    recipientLabel: "",
    languages: [],
    messageRef: "",
    note: "",
  };
  const form = useForm({
    defaultValues,
    onSubmitInvalid: invalid,
    onSubmit: async ({ value }) => {
      const result = await command.run(preview, value);
      if (result._tag !== "success") return;
      const id = result.value.frontmatter?.["id"];
      if (typeof id === "string") saved(id);
    },
  });
  const validators = <K extends keyof DispatchInput>(key: K) => {
    const check = ({ value }: { value: DispatchInput[K] }) => {
      const issues = validateDispatchInput(
        { ...form.state.values, [key]: value },
        currentDay.value,
        preview,
      );
      const issue = issues.find((each) => each.key === key);
      return issue === undefined ? undefined : t.issues[issue.code];
    };
    return { onChange: check, onSubmit: check };
  };
  const submit = () => {
    if (!command.pending.value) void form.handleSubmit();
  };
  return { form, validators, submit, pending: command.pending, message: command.message };
};

export type DispatchFormFields = Pick<ReturnType<typeof useDispatchForm>, "form" | "validators">;

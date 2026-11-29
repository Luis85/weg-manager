import { useForm } from "@tanstack/vue-form";
import {
  createOwnerInformation,
  updateOwnerInformation,
  type OwnerInformation,
} from "../../application/outbox";
import {
  ownerInformationContent,
  validateOwnerInformationInput,
  type OwnerInformationInput,
} from "../../domain/outbox";
import { useCommand, useMessages } from "../shell";

export const useOwnerInformationForm = (options: {
  readonly draft: OwnerInformation | undefined;
  readonly invalid: () => void;
  readonly saved: (id: string) => void;
}) => {
  const t = useMessages().outbox.owner;
  const create = useCommand(createOwnerInformation);
  const update = useCommand(updateOwnerInformation);
  const command = options.draft === undefined ? create : update;
  const form = useForm({
    defaultValues: ownerInformationContent(options.draft?.values ?? {}),
    onSubmitInvalid: options.invalid,
    onSubmit: async ({ value }) => {
      const current = options.draft;
      const result =
        current === undefined ? await create.run(value) : await update.run(current, value);
      if (result._tag !== "success") return;
      const id = result.value.frontmatter?.["id"];
      if (typeof id === "string") options.saved(id);
    },
  });
  const validators = <K extends keyof OwnerInformationInput>(key: K) => {
    const field = ({ value }: { value: OwnerInformationInput[K] }) => {
      const issues = validateOwnerInformationInput({ ...form.state.values, [key]: value });
      if (!issues.some((issue) => issue.key === key)) return undefined;
      if (key === "title") return t.titleIssue;
      if (key === "community_id") return t.communityIssue;
      return t.fieldIssue;
    };
    return { onChange: field, onSubmit: field };
  };
  const submit = () => {
    if (!command.pending.value) void form.handleSubmit();
  };
  return { form, validators, submit, pending: command.pending, message: command.message };
};

export type OwnerInformationFormFields = Pick<
  ReturnType<typeof useOwnerInformationForm>,
  "form" | "validators"
>;

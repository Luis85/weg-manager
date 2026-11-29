import { computed } from "vue";
import { contactList, contactListChanges, shownName } from "../../application/contacts";
import { canReceiveDecisionDraft } from "../../domain/week";
import { useStream } from "../shell";

export type DecisionRecipient = { readonly value: string; readonly label: string };

export const useDecisionRecipients = (community: () => string | undefined) => {
  const contacts = useStream(contactList, contactListChanges);
  return computed(() =>
    contacts.value.records.flatMap((contact): DecisionRecipient[] => {
      const { id, editable, values } = contact;
      if (id === undefined || !editable || !canReceiveDecisionDraft(values, community())) return [];
      return [{ value: id, label: shownName(contact) }];
    }),
  );
};

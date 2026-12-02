import { computed } from "vue";
import { SETUP, type Community } from "../../application/communities";
import { CONTACTS, contactList, contactListChanges } from "../../application/contacts";
import { MATTERS, type Matter } from "../../application/matters";
import type { RecordList } from "../../application/notes";
import {
  firstStepsHidden,
  firstStepsHiddenChanges,
  firstStepsProgress,
  hideFirstSteps,
} from "../../application/overview";
import { useCommand, useNavigate, useOpenRecordCreate, useStream } from "../shell";

export const useFirstSteps = (
  communities: () => RecordList<Community>,
  matters: () => RecordList<Matter>,
  selected: () => string | undefined,
) => {
  const contacts = useStream(contactList, contactListChanges);
  const hidden = useStream(firstStepsHidden, firstStepsHiddenChanges);
  const hide = useCommand(hideFirstSteps);
  const navigate = useNavigate();
  const create = useOpenRecordCreate();
  const lists = computed(() => ({
    communities: communities(),
    matters: matters(),
    contacts: contacts.value,
  }));
  const progress = computed(() =>
    Object.values(lists.value).every((list) => list.ready && list.failure === undefined)
      ? firstStepsProgress(lists.value, selected())
      : undefined,
  );
  const openManager = () => {
    const current = progress.value;
    if (current === undefined) return navigate(SETUP);
    create(CONTACTS, current.community);
  };
  const openMatter = (guided: boolean) => {
    const current = progress.value;
    if (current === undefined) return navigate(SETUP);
    create(guided && !current.selectedManager ? CONTACTS : MATTERS, current.community);
  };
  return { progress, hidden, hide, openMatter, openManager };
};

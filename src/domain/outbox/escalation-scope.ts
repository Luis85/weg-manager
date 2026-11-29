import { parseRole, type ContactFields } from "../contacts";
import type { MatterFields } from "../matters";
import { isCalendarDate, type PartialValues } from "../notes";
import { dispatchOriginOf, type DispatchFields } from "./dispatch";

type MatterScope = Pick<
  PartialValues<MatterFields>,
  "kind" | "status" | "community_id" | "responsible_id"
>;

export const isActiveManagerPromise = (matter: MatterScope): boolean =>
  matter.kind === "manager_promise" && (matter.status === "open" || matter.status === "unclear");

export const isManagementContact = (
  contact: PartialValues<ContactFields>,
  communityId: string,
): boolean =>
  contact.inactive !== true &&
  (contact.roles ?? []).some((entry) => {
    const role = parseRole(entry);
    return role?.community === communityId && role.role === "manager";
  });

const receiptMetadata = ({
  title,
  channel,
  recipient_label,
}: PartialValues<DispatchFields>): boolean =>
  title !== undefined && channel !== undefined && recipient_label !== undefined;

export const isEscalationReceipt = (
  dispatch: PartialValues<DispatchFields>,
  matterId: string,
  matter: MatterScope,
  today: string,
): boolean => {
  const { community_id, recipient_id, matter_ids, sent_on } = dispatch;
  return (
    receiptMetadata(dispatch) &&
    dispatchOriginOf(dispatch)?.kind === "message-bundle" &&
    community_id === matter.community_id &&
    recipient_id === matter.responsible_id &&
    matter_ids?.includes(matterId) === true &&
    sent_on !== undefined &&
    isCalendarDate(sent_on) &&
    sent_on <= today
  );
};

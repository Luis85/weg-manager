import type {
  Dispatch,
  MessageBundle,
  OwnerInformation,
  OwnerInformationPreview,
} from "../../application/outbox";

type DispatchAction = {
  readonly resend: Dispatch | undefined;
  readonly trigger: HTMLElement;
};

export type DispatchIntent = DispatchAction &
  (
    | {
        readonly kind: "message-bundle";
        readonly source: MessageBundle;
        readonly preview: { readonly text: string; readonly attachmentPaths: readonly string[] };
      }
    | {
        readonly kind: "owner-information";
        readonly source: OwnerInformation;
        readonly preview: OwnerInformationPreview;
      }
  );

import { Context, Effect, Layer } from "effect";
import type { GoogleService } from "../../domain/google";
import type { BundleLanguage } from "../../domain/outbox";
import type { DispatchPreview } from "../outbox";
import { googleError, type GooglePilotError } from "./errors";

export type GoogleAccount = {
  readonly subject: string;
  readonly email: string;
  readonly services: readonly GoogleService[];
};
export type GoogleCredentials = GoogleAccount & {
  readonly accessToken: string;
  readonly expiresAt: number;
};
export type GoogleWrite =
  | { readonly status: "confirmed"; readonly value: { readonly id: string } }
  | { readonly status: "failed" | "unknown"; readonly reason: string };
export type GoogleFile = { readonly name: string; readonly bytes: Uint8Array };
export type GmailTransfer = {
  readonly from: string;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly bcc: readonly string[];
  readonly subject: string;
  readonly text: string;
  readonly attachments: readonly GoogleFile[];
  readonly messageId: string;
};
type DriveStep = GoogleWrite | { readonly status: "not-attempted" };
export type DriveTransferResult = {
  readonly name: string;
  readonly target?: GoogleWrite;
  readonly upload: DriveStep;
  readonly permissions: readonly { readonly recipient: string; readonly result: DriveStep }[];
  readonly accessVerified: boolean;
  readonly link?: string;
};
export class GoogleHost extends Context.Service<
  GoogleHost,
  {
    readonly available: Effect.Effect<boolean>;
    authorize(
      services: readonly GoogleService[],
    ): Effect.Effect<GoogleCredentials, GooglePilotError>;
    revoke(token: string): Effect.Effect<void, GooglePilotError>;
    send(token: string, input: GmailTransfer): Effect.Effect<GoogleWrite>;
    share(
      token: string,
      input: {
        readonly owner: string;
        readonly recipients: readonly string[];
        readonly files: readonly GoogleFile[];
      },
    ): Effect.Effect<readonly DriveTransferResult[]>;
  }
>()("weg-manager/application/GoogleHost") {}

export const unavailableGoogleHost = Layer.succeed(GoogleHost, {
  available: Effect.succeed(false),
  authorize: () => Effect.fail(googleError("unavailable")),
  revoke: () => Effect.void,
  send: () => Effect.succeed({ status: "failed", reason: "authorization" }),
  share: () => Effect.succeed([]),
});

export type GoogleGmailInput = {
  readonly to: string;
  readonly cc: string;
  readonly bcc: string;
  readonly subject: string;
  readonly languages: readonly BundleLanguage[];
  readonly attachments: readonly string[];
};
export type GoogleDriveInput = {
  readonly recipients: string;
  readonly document: boolean;
  readonly attachments: readonly string[];
};
export type PreparedSource =
  | {
      readonly service: "gmail";
      readonly dispatch: DispatchPreview;
      readonly input: GoogleGmailInput;
    }
  | { readonly service: "drive"; readonly outputId: string; readonly input: GoogleDriveInput };
export type GooglePreview = {
  readonly id: string;
  readonly service: GoogleService;
  readonly account: string;
  readonly community: string;
  readonly recipientLabel: string;
  readonly title: string;
  readonly recipients: readonly string[];
  readonly cc: readonly string[];
  readonly bcc: readonly string[];
  readonly text: string;
  readonly files: readonly { readonly path: string; readonly name: string }[];
  readonly messageId?: string;
};

import { Effect, Layer } from "effect";
import { Platform, type Plugin } from "obsidian";
import { GoogleHost, GooglePilotError } from "../../../application/google";
import { authorizeGoogle, GoogleAuthorizationFailure, revokeGoogle } from "./google-auth";
import { desktopGoogleRequest } from "./google-auth-network";
import { sendGmail, shareDrive } from "./google-transfer";

type DesktopHost = {
  readonly require?: (module: "electron") => {
    readonly shell: { openExternal(url: string): Promise<void> };
  };
};

const fail = (failure: unknown) =>
  new GooglePilotError({
    reason: failure instanceof GoogleAuthorizationFailure ? failure.code : "unavailable",
  });

/** A total transfer timeout bounds even multi-file and multi-recipient operations. */
const transportRequest = (signal: AbortSignal): typeof fetch => {
  const deadline = AbortSignal.timeout(60_000);
  return (url, init) =>
    desktopGoogleRequest(url, {
      ...init,
      signal: AbortSignal.any([signal, deadline, ...(init?.signal ? [init.signal] : [])]),
    });
};

export const googleHostLayer = (plugin: Plugin) =>
  Layer.succeed(GoogleHost, {
    available: Effect.sync(
      () =>
        Platform.isDesktopApp &&
        Boolean(
          plugin.app.secretStorage?.getSecret("weg-manager-google-client-id") &&
          plugin.app.secretStorage.getSecret("weg-manager-google-client-secret"),
        ),
    ),
    authorize: (services) =>
      Effect.tryPromise({
        try: async (signal) => {
          if (!Platform.isDesktopApp) throw new GoogleAuthorizationFailure("unavailable");
          const { secretStorage } = plugin.app;
          const clientId = secretStorage?.getSecret("weg-manager-google-client-id")?.trim();
          const clientSecret = secretStorage?.getSecret("weg-manager-google-client-secret")?.trim();
          const load = (window as DesktopHost).require;
          if (!clientId || !clientSecret) throw new GoogleAuthorizationFailure("configuration");
          if (load === undefined) throw new GoogleAuthorizationFailure("unavailable");
          return authorizeGoogle({
            clientId,
            clientSecret,
            services,
            signal,
            openBrowser: (url) => load("electron").shell.openExternal(url),
          });
        },
        catch: fail,
      }),
    revoke: (token) =>
      Effect.tryPromise({
        try: (signal) => revokeGoogle(token, signal),
        catch: fail,
      }),
    send: (token, input) =>
      Effect.promise((signal) => sendGmail(token, input, transportRequest(signal))),
    share: (token, input) =>
      Effect.promise((signal) => shareDrive(token, input, transportRequest(signal))),
  });

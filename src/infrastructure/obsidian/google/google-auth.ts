import { receiveGoogleCallback } from "./google-auth-loopback";
import { desktopGoogleRequest } from "./google-auth-network";

const AUTHORIZATION_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const APP_CLIENT = /^[a-zA-Z0-9._-]+\.apps\.googleusercontent\.com$/u;
const BEARER = /^[a-zA-Z0-9._~+/-]+=*$/u;
const IDENTITY_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/userinfo.email"];
const SERVICE_SCOPES = {
  gmail: "https://www.googleapis.com/auth/gmail.send",
  drive: "https://www.googleapis.com/auth/drive.file",
} as const;

type Service = keyof typeof SERVICE_SCOPES;
type Options = {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly services: ReadonlyArray<Service>;
  readonly signal: AbortSignal;
  readonly openBrowser: (url: string) => void | Promise<void>;
  readonly request?: typeof fetch;
  readonly completeMessage?: string;
};

type FailureCode =
  "configuration" | "denied" | "aborted" | "timeout" | "unavailable" | "identity" | "permissions";

export class GoogleAuthorizationFailure extends Error {
  constructor(readonly code: FailureCode) {
    super(code);
  }
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/u, "");

const randomValue = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

const authorizationUrl = (
  options: Options,
  redirectUri: string,
  state: string,
  challenge: string,
) => {
  const url = new URL(AUTHORIZATION_URL);
  url.search = new URLSearchParams({
    client_id: options.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: [
      ...new Set([
        "openid",
        "email",
        ...options.services.map((service) => SERVICE_SCOPES[service]),
      ]),
    ].join(" "),
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    access_type: "online",
    prompt: "select_account consent",
  }).toString();
  return url.href;
};

const providerObject = async (response: Response) => {
  if (!response.ok) throw new GoogleAuthorizationFailure("unavailable");
  const value: unknown = await response.json();
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new GoogleAuthorizationFailure("unavailable");
  }
  return value as Record<string, unknown>;
};

const sessionToken = (token: Record<string, unknown>) => {
  const { access_token: accessToken, expires_in: duration, token_type: kind, scope } = token;
  if (typeof accessToken !== "string" || !BEARER.test(accessToken) || kind !== "Bearer") {
    throw new GoogleAuthorizationFailure("unavailable");
  }
  if (typeof duration !== "number" || !Number.isSafeInteger(duration) || duration <= 0) {
    throw new GoogleAuthorizationFailure("unavailable");
  }
  if (typeof scope !== "string") throw new GoogleAuthorizationFailure("permissions");
  return {
    accessToken,
    expiresAt: Date.now() + duration * 1000,
    scopes: scope.trim().split(/\s+/u),
  };
};

const approvedServices = (wanted: ReadonlyArray<Service>, scopes: ReadonlyArray<string>) => {
  const allowed = new Set([
    ...IDENTITY_SCOPES,
    ...wanted.map((service) => SERVICE_SCOPES[service]),
  ]);
  const granted = [...new Set(wanted)].filter((service) =>
    scopes.includes(SERVICE_SCOPES[service]),
  );
  if (granted.length === 0 || !scopes.every((scope) => allowed.has(scope))) {
    throw new GoogleAuthorizationFailure("permissions");
  }
  return granted;
};

const verifiedIdentity = (identity: Record<string, unknown>) => {
  const { sub: subject, email, email_verified: verified } = identity;
  if (typeof subject !== "string" || subject.length === 0 || verified !== true) {
    throw new GoogleAuthorizationFailure("identity");
  }
  if (typeof email !== "string" || !/^[^\s@<>]+@[^\s@<>]+$/u.test(email)) {
    throw new GoogleAuthorizationFailure("identity");
  }
  return { subject, email };
};

const exchangeCode = async (
  options: Options,
  callback: { readonly code: string; readonly redirectUri: string },
  verifier: string,
  signal: AbortSignal,
) => {
  const request = options.request ?? desktopGoogleRequest;
  const token = sessionToken(
    await providerObject(
      await request(TOKEN_URL, {
        method: "POST",
        redirect: "error",
        signal,
        body: new URLSearchParams({
          client_id: options.clientId,
          client_secret: options.clientSecret,
          code: callback.code,
          code_verifier: verifier,
          grant_type: "authorization_code",
          redirect_uri: callback.redirectUri,
        }),
      }),
    ),
  );
  const services = approvedServices(options.services, token.scopes);
  const identity = await providerObject(
    await request(USERINFO_URL, {
      redirect: "error",
      signal,
      headers: { Authorization: `Bearer ${token.accessToken}` },
    }),
  );
  return {
    ...verifiedIdentity(identity),
    services,
    accessToken: token.accessToken,
    expiresAt: token.expiresAt,
  };
};

const within = async <A>(
  caller: AbortSignal,
  timeout: number,
  run: (signal: AbortSignal) => Promise<A>,
) => {
  const deadline = AbortSignal.timeout(timeout);
  const signal = AbortSignal.any([caller, deadline]);
  try {
    signal.throwIfAborted();
    return await run(signal);
  } catch (error) {
    if (caller.aborted) throw new GoogleAuthorizationFailure("aborted");
    if (deadline.aborted) throw new GoogleAuthorizationFailure("timeout");
    if (error instanceof GoogleAuthorizationFailure) throw error;
    throw new GoogleAuthorizationFailure("unavailable");
  }
};

/** Authorizes the selected services in the system browser and keeps no refresh token. */
export const authorizeGoogle = async (options: Options) =>
  within(options.signal, 120_000, async (signal) => {
    if (
      !APP_CLIENT.test(options.clientId) ||
      !options.clientSecret.trim() ||
      options.services.length === 0
    ) {
      throw new GoogleAuthorizationFailure("configuration");
    }
    const state = randomValue();
    const verifier = randomValue();
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    const challenge = base64url(new Uint8Array(digest));
    const callback = await receiveGoogleCallback({
      state,
      signal,
      completeMessage: options.completeMessage,
      openBrowser: (redirectUri) =>
        options.openBrowser(authorizationUrl(options, redirectUri, state, challenge)),
    });
    if (callback === undefined) throw new GoogleAuthorizationFailure("denied");
    return exchangeCode(options, callback, verifier, signal);
  });

export const revokeGoogle = async (
  accessToken: string,
  signal: AbortSignal,
  request: typeof fetch = desktopGoogleRequest,
) =>
  within(signal, 15_000, async (bounded) => {
    const response = await request(REVOKE_URL, {
      method: "POST",
      redirect: "error",
      signal: bounded,
      body: new URLSearchParams({ token: accessToken }),
    });
    if (!response.ok) throw new GoogleAuthorizationFailure("unavailable");
  });

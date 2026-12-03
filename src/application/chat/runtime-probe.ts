import { Context, Effect, Layer } from "effect";

export type ChatProbeAuth =
  "subscription-login" | "signed-out" | "different-login" | "expired" | "unknown";

export type ChatProbeReport =
  | { readonly state: "not-supported" | "not-found" | "failed" }
  | { readonly state: "found"; readonly version: string; readonly auth: ChatProbeAuth };

/** Diagnostic status is independent of permission to send a model request. */
export class ChatRuntimeProbe extends Context.Service<
  ChatRuntimeProbe,
  { readonly inspect: Effect.Effect<ChatProbeReport> }
>()("weg-manager/application/ChatRuntimeProbe") {}

export const unsupportedChatRuntimeProbe = Layer.succeed(ChatRuntimeProbe, {
  inspect: Effect.succeed<ChatProbeReport>({ state: "not-supported" }),
});

export const parseChatVersion = (stdout: string): string | undefined =>
  /^([0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}) \(Claude Code\)$/.exec(stdout.trim())?.[1];

const differentMethods = new Set(["api_key", "api_key_helper", "oauth_token", "third_party"]);
const subscriptionPlans = new Set(["pro", "max", "ultra", "team", "enterprise"]);

const statusObject = (stdout: string): Readonly<Record<string, unknown>> | undefined => {
  try {
    const result: unknown = JSON.parse(stdout);
    return result !== null && typeof result === "object" && !Array.isArray(result)
      ? (result as Readonly<Record<string, unknown>>)
      : undefined;
  } catch {
    return undefined;
  }
};

const subscriptionExpiry = (value: unknown, nowMillis: number): ChatProbeAuth => {
  if (value === undefined || value === null) return "subscription-login";
  if (typeof value !== "string") return "unknown";
  const expires = Date.parse(value);
  if (!Number.isFinite(expires)) return "unknown";
  return expires <= nowMillis ? "expired" : "subscription-login";
};

const accountKind = (
  { authMethod, apiProvider, subscriptionType, loginExpiresAt }: Readonly<Record<string, unknown>>,
  hasAlternativeEnvironment: boolean,
  nowMillis: number,
): ChatProbeAuth => {
  if (typeof authMethod !== "string") return "unknown";
  if (hasAlternativeEnvironment || differentMethods.has(authMethod)) return "different-login";
  if (
    authMethod !== "claude.ai" ||
    apiProvider !== "firstParty" ||
    typeof subscriptionType !== "string" ||
    !subscriptionPlans.has(subscriptionType)
  )
    return "unknown";
  return subscriptionExpiry(loginExpiresAt, nowMillis);
};

/** Interpret the documented CLI shape without returning account fields or a billing assertion. */
export const classifyChatAuth = (
  stdout: string,
  exitCode: number | null,
  hasAlternativeEnvironment: boolean,
  nowMillis: number,
): ChatProbeAuth => {
  const status = statusObject(stdout);
  if (status === undefined) return "unknown";
  if (exitCode === 1 && status["loggedIn"] === false && status["authMethod"] === "none") {
    return "signed-out";
  }
  return exitCode === 0 && status["loggedIn"] === true
    ? accountKind(status, hasAlternativeEnvironment, nowMillis)
    : "unknown";
};

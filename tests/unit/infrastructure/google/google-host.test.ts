import { Effect } from "effect";
import { Platform, Plugin } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GoogleHost, type GmailTransfer } from "../../../../src/application/google";
import { googleHostLayer } from "../../../../src/infrastructure/obsidian/google";
import {
  authorizeGoogle,
  GoogleAuthorizationFailure,
  revokeGoogle,
} from "../../../../src/infrastructure/obsidian/google/google-auth";
import { desktopGoogleRequest } from "../../../../src/infrastructure/obsidian/google/google-auth-network";
import {
  sendGmail,
  shareDrive,
} from "../../../../src/infrastructure/obsidian/google/google-transfer";
import { createTestPlugin } from "@test/obsidian";

vi.mock("obsidian", () => import("@test/obsidian"));
vi.mock("../../../../src/infrastructure/obsidian/google/google-auth", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../../src/infrastructure/obsidian/google/google-auth")
  >()),
  authorizeGoogle: vi.fn<typeof authorizeGoogle>(),
  revokeGoogle: vi.fn<typeof revokeGoogle>(),
}));
vi.mock("../../../../src/infrastructure/obsidian/google/google-auth-network", () => ({
  desktopGoogleRequest: vi.fn<typeof desktopGoogleRequest>(),
}));
vi.mock("../../../../src/infrastructure/obsidian/google/google-transfer", () => ({
  sendGmail: vi.fn<typeof sendGmail>(),
  shareDrive: vi.fn<typeof shareDrive>(),
}));

const CLIENT_ID = "1234-pilot-example.apps.googleusercontent.com";
const CLIENT_SECRET = "synthetic-client-secret";
const ACCESS_TOKEN = "synthetic-access-token";
const KEYS = ["weg-manager-google-client-id", "weg-manager-google-client-secret"] as const;
const account = {
  subject: "synthetic-pilot-subject",
  email: "pilot@example.test",
  services: ["gmail", "drive"] as const,
  accessToken: ACCESS_TOKEN,
  expiresAt: 10_000,
};

class PilotTestPlugin extends Plugin {}

const pilot = (clientId?: string, clientSecret?: string) => {
  const { plugin } = createTestPlugin(PilotTestPlugin);
  const entries = new Map<string, string | undefined>([
    [KEYS[0], clientId],
    [KEYS[1], clientSecret],
  ]);
  const getSecret = vi.fn<(key: string) => string | null>((key) => entries.get(key) ?? null);
  if (clientId !== undefined || clientSecret !== undefined) {
    Object.defineProperty(plugin.app, "secretStorage", { value: { getSecret } });
  }
  const run = <A, E>(use: (host: typeof GoogleHost.Service) => Effect.Effect<A, E>) =>
    Effect.runPromise(
      Effect.flatMap(GoogleHost, use).pipe(Effect.provide(googleHostLayer(plugin))),
    );
  return { getSecret, run };
};

const gmail: GmailTransfer = {
  from: account.email,
  to: ["recipient@example.test"],
  cc: [],
  bcc: [],
  subject: "Synthetic approved subject",
  text: "Synthetic approved body",
  attachments: [],
  messageId: "<attempt-1@example.test>",
};

afterEach(() => {
  Platform.isDesktopApp = true;
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Google host in Obsidian", () => {
  it("does not read pilot credentials or start authentication on mobile", async () => {
    Platform.isDesktopApp = false;
    const { getSecret, run } = pilot(CLIENT_ID, CLIENT_SECRET);
    await expect(run((host) => host.available)).resolves.toBe(false);
    await expect(run((host) => Effect.flip(host.authorize(["gmail"])))).resolves.toMatchObject({
      _tag: "GooglePilotError",
      reason: "unavailable",
    });
    expect(getSecret).not.toHaveBeenCalled();
    expect(authorizeGoogle).not.toHaveBeenCalled();
  });

  it.each([
    ["no SecretStorage", undefined, undefined],
    ["no client ID", undefined, CLIENT_SECRET],
    ["no client secret", CLIENT_ID, undefined],
    ["blank client secret", CLIENT_ID, " 	 "],
  ])("keeps the pilot disabled with %s", async (_, clientId, clientSecret) => {
    vi.stubGlobal("window", {});
    const { run } = pilot(clientId, clientSecret);
    await expect(run((host) => host.available)).resolves.toBe(false);
    await expect(run((host) => Effect.flip(host.authorize(["gmail"])))).resolves.toMatchObject({
      _tag: "GooglePilotError",
      reason: "configuration",
    });
    expect(authorizeGoogle).not.toHaveBeenCalled();
  });

  it("opens the system browser with credentials read only from the two named Secrets", async () => {
    const { getSecret, run } = pilot(` ${CLIENT_ID} `, ` ${CLIENT_SECRET} `);
    const openExternal = vi.fn<(url: string) => Promise<void>>().mockResolvedValue(undefined);
    const require = vi.fn<(name: string) => { shell: { openExternal: typeof openExternal } }>(
      () => ({ shell: { openExternal } }),
    );
    vi.stubGlobal("window", { require });
    const authorization = "https://accounts.google.com/o/oauth2/v2/auth?state=synthetic-state";
    vi.mocked(authorizeGoogle).mockImplementation(async (options) => {
      expect(options.clientId).toBe(CLIENT_ID);
      expect(options.clientSecret).toBe(CLIENT_SECRET);
      expect(options.services).toEqual(["gmail", "drive"]);
      expect(options.signal.aborted).toBe(false);
      await options.openBrowser(authorization);
      return { ...account, services: ["gmail", "drive"] };
    });

    await expect(run((host) => host.available)).resolves.toBe(true);
    await expect(run((host) => host.authorize(["gmail", "drive"]))).resolves.toEqual(account);
    expect(getSecret.mock.calls.map(([key]) => key)).toEqual([...KEYS, ...KEYS]);
    expect(require).toHaveBeenCalledExactlyOnceWith("electron");
    expect(openExternal).toHaveBeenCalledExactlyOnceWith(authorization);
  });

  it("reports an unavailable desktop host without opening an embedded browser", async () => {
    vi.stubGlobal("window", {});
    const { run } = pilot(CLIENT_ID, CLIENT_SECRET);
    await expect(run((host) => Effect.flip(host.authorize(["gmail"])))).resolves.toMatchObject({
      reason: "unavailable",
    });
    expect(authorizeGoogle).not.toHaveBeenCalled();
  });

  it("keeps known authorization errors and sanitizes unexpected host errors", async () => {
    vi.stubGlobal("window", { require: vi.fn<() => object>() });
    const { run } = pilot(CLIENT_ID, CLIENT_SECRET);
    const privateError = new Error("synthetic-private-diagnostic");
    vi.mocked(authorizeGoogle)
      .mockRejectedValueOnce(new GoogleAuthorizationFailure("permissions"))
      .mockRejectedValueOnce(privateError);

    const attempt = () => run((host) => Effect.flip(host.authorize(["drive"])));
    await expect(attempt()).resolves.toMatchObject({ reason: "permissions" });
    const unknown = await attempt();
    expect(unknown.reason).toBe("unavailable");
    expect(String(unknown)).not.toContain(privateError.message);
  });

  it("passes the explicitly supplied session bearer and effect signal to revocation", async () => {
    const { run } = pilot();
    vi.mocked(revokeGoogle)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new GoogleAuthorizationFailure("timeout"));
    await expect(run((host) => host.revoke(ACCESS_TOKEN))).resolves.toBeUndefined();
    const [token, signal] = vi.mocked(revokeGoogle).mock.calls[0] ?? [];
    expect(token).toBe(ACCESS_TOKEN);
    expect(signal).toBeInstanceOf(AbortSignal);
    await expect(run((host) => Effect.flip(host.revoke(ACCESS_TOKEN)))).resolves.toMatchObject({
      reason: "timeout",
    });
  });

  it("uses one transfer deadline and preserves an individual request's cancellation signal", async () => {
    const { run } = pilot(CLIENT_ID, CLIENT_SECRET);
    const deadline = new AbortController();
    const requestSignal = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
    vi.mocked(desktopGoogleRequest).mockImplementation(async (_url, init) => {
      expect(init?.signal?.aborted).toBe(false);
      return Response.json({ accepted: true });
    });
    const confirmed = { status: "confirmed", value: { id: "synthetic-remote-id" } } as const;
    vi.mocked(sendGmail).mockImplementation(async (token, input, request) => {
      expect(token).toBe(ACCESS_TOKEN);
      expect(input).toBe(gmail);
      const endpoint = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
      await request(endpoint, { method: "POST", signal: requestSignal.signal });
      await request(endpoint);
      const first = vi.mocked(desktopGoogleRequest).mock.calls[0]?.[1]?.signal;
      const second = vi.mocked(desktopGoogleRequest).mock.calls[1]?.[1]?.signal;
      requestSignal.abort();
      expect(first?.aborted).toBe(true);
      expect(second?.aborted).toBe(false);
      deadline.abort();
      expect(second?.aborted).toBe(true);
      return confirmed;
    });

    await expect(run((host) => host.send(ACCESS_TOKEN, gmail))).resolves.toEqual(confirmed);
    expect(timeout).toHaveBeenCalledExactlyOnceWith(60_000);
  });

  it("uses the same bounded network transport for Drive", async () => {
    const { run } = pilot(CLIENT_ID, CLIENT_SECRET);
    const drive = {
      owner: account.email,
      recipients: ["recipient@example.test"],
      files: [{ name: "synthetic.md", bytes: new Uint8Array([0x61]) }],
    };
    const endpoint =
      "https://www.googleapis.com/drive/v3/files?fields=id,mimeType,ownedByMe,driveId";
    vi.mocked(desktopGoogleRequest).mockResolvedValue(new Response(null, { status: 204 }));
    vi.mocked(shareDrive).mockImplementation(async (token, input, request) => {
      expect(token).toBe(ACCESS_TOKEN);
      expect(input).toBe(drive);
      await request(endpoint, { method: "POST" });
      return [];
    });

    await expect(run((host) => host.share(ACCESS_TOKEN, drive))).resolves.toEqual([]);
    const [url, options] = vi.mocked(desktopGoogleRequest).mock.calls[0] ?? [];
    expect(url).toBe(endpoint);
    expect(options?.method).toBe("POST");
    expect(options?.signal).toBeInstanceOf(AbortSignal);
  });
});

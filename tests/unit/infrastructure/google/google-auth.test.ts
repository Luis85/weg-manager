import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { describe, expect, it, vi } from "vitest";
import {
  authorizeGoogle,
  revokeGoogle,
} from "../../../../src/infrastructure/obsidian/google/google-auth";

const CLIENT_ID = "1234-pilot-example.apps.googleusercontent.com";
const CLIENT_SECRET = "synthetic-client-secret";
const ACCESS_TOKEN = "synthetic-access-token";
const GMAIL = "https://www.googleapis.com/auth/gmail.send";
const DRIVE = "https://www.googleapis.com/auth/drive.file";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";

const callback = (authorization: URL) => {
  const redirect = new URL(authorization.searchParams.get("redirect_uri") ?? "");
  const state = authorization.searchParams.get("state") ?? "";
  redirect.searchParams.set("state", state);
  redirect.searchParams.set("code", "synthetic-authorization-code");
  return redirect;
};

const fakeGoogle = (
  scope = `openid https://www.googleapis.com/auth/userinfo.email ${GMAIL}`,
  identity: Record<string, unknown> = {
    sub: "stable-provider-subject",
    email: "pilot@example.test",
    email_verified: true,
  },
) =>
  vi.fn<typeof fetch>().mockImplementation(async (url) => {
    if (url === TOKEN_URL) {
      return Response.json({
        access_token: ACCESS_TOKEN,
        token_type: "Bearer",
        expires_in: 3600,
        scope,
        refresh_token: "unused-refresh-token",
      });
    }
    if (url === USERINFO_URL) return Response.json(identity);
    throw new Error("Unexpected request");
  });

const openToValidCallback = async (browser: string) => {
  const result = await globalThis.fetch(callback(new URL(browser)));
  expect(result.status).toBe(204);
};

const defaults = () => ({
  clientId: CLIENT_ID,
  clientSecret: CLIENT_SECRET,
  services: ["gmail"] as const,
  openBrowser: openToValidCallback,
  signal: new AbortController().signal,
});

describe("desktop Google authorization", () => {
  it("uses a PKCE-protected loopback and exchanges only a callback with its own state", async () => {
    const request = fakeGoogle();
    const opened: URL[] = [];
    const before = Date.now();
    const account = await authorizeGoogle({
      ...defaults(),
      services: ["gmail", "drive"],
      completeMessage: "Return to Obsidian.",
      request,
      openBrowser: async (target) => {
        const url = new URL(target);
        opened.push(url);
        const response = callback(url);
        expect(response.hostname).toBe("127.0.0.1");
        expect(Number(response.port)).toBeGreaterThan(0);
        response.searchParams.set("state", "unrelated-browser-session");
        expect((await globalThis.fetch(response)).status).toBe(400);
        const duplicate = callback(url);
        duplicate.searchParams.append("state", "unrelated-browser-session");
        expect((await globalThis.fetch(duplicate)).status).toBe(400);
        const contradictory = callback(url);
        contradictory.searchParams.set("error", "access_denied");
        expect((await globalThis.fetch(contradictory)).status).toBe(400);
        const unrelated = callback(url);
        unrelated.pathname = "/not-the-callback";
        expect((await globalThis.fetch(unrelated)).status).toBe(400);
        expect(request).not.toHaveBeenCalled();
        const accepted = await globalThis.fetch(callback(url));
        expect(await accepted.text()).toBe("Return to Obsidian.");
        expect(accepted.headers.get("referrer-policy")).toBe("no-referrer");
      },
    });

    const { expiresAt, ...identityAndGrant } = account;
    expect(identityAndGrant).toEqual({
      subject: "stable-provider-subject",
      email: "pilot@example.test",
      services: ["gmail"],
      accessToken: ACCESS_TOKEN,
    });
    expect(expiresAt).toBeGreaterThanOrEqual(before + 3_600_000);
    const [authorization] = opened;
    expect(authorization?.origin).toBe("https://accounts.google.com");
    const params = authorization?.searchParams;
    expect(params?.get("scope")?.split(" ")).toEqual(["openid", "email", GMAIL, DRIVE]);
    expect(params?.get("access_type")).toBe("online");
    expect(params?.has("client_secret")).toBe(false);
    expect(params?.get("code_challenge_method")).toBe("S256");
    const [, tokenRequest] = request.mock.calls[0] ?? [];
    expect(tokenRequest?.body).toBeInstanceOf(URLSearchParams);
    const form = tokenRequest?.body as URLSearchParams;
    expect(form.get("client_secret")).toBe(CLIENT_SECRET);
    expect(form.get("code")).toBe("synthetic-authorization-code");
    expect(form.get("redirect_uri")).toBe(params?.get("redirect_uri"));
    expect(
      createHash("sha256")
        .update(form.get("code_verifier") ?? "")
        .digest("base64url"),
    ).toBe(params?.get("code_challenge"));
    expect(request).toHaveBeenLastCalledWith(
      USERINFO_URL,
      expect.objectContaining({
        headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
        redirect: "error",
      }),
    );
  });

  it.each([
    ["identity scope only", "openid email"],
    ["a service not selected in Obsidian", `openid email ${GMAIL} ${DRIVE}`],
    ["a broad mailbox permission", `openid email ${GMAIL} https://mail.google.com/`],
  ])("rejects %s without requesting identity", async (_, scopes) => {
    const request = fakeGoogle(scopes);
    await expect(authorizeGoogle({ ...defaults(), request })).rejects.toMatchObject({
      code: "permissions",
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      "unverified email",
      { sub: "stable-provider-subject", email: "pilot@example.test", email_verified: false },
    ],
    ["missing subject", { email: "pilot@example.test", email_verified: true }],
    ["missing email", { sub: "stable-provider-subject", email_verified: true }],
    [
      "invalid email",
      { sub: "stable-provider-subject", email: "not-an-address", email_verified: true },
    ],
  ])("rejects an incomplete Google identity (%s)", async (_, identity) => {
    const request = fakeGoogle(`openid email ${GMAIL}`, {
      ...identity,
    });
    await expect(authorizeGoogle({ ...defaults(), request })).rejects.toMatchObject({
      code: "identity",
    });
  });

  it.each([
    ["HTTP error", () => Response.json({ error: "synthetic-provider-secret" }, { status: 500 })],
    ["unexpected response", () => Response.json([])],
    [
      "invalid bearer syntax",
      () =>
        Response.json({ access_token: "embedded space", token_type: "Bearer", expires_in: 3600 }),
    ],
    [
      "invalid expiry",
      () => Response.json({ access_token: ACCESS_TOKEN, token_type: "Bearer", expires_in: -1 }),
    ],
    [
      "nonnumeric expiry",
      () => Response.json({ access_token: ACCESS_TOKEN, token_type: "Bearer", expires_in: "3600" }),
    ],
    [
      "missing scope",
      () => Response.json({ access_token: ACCESS_TOKEN, token_type: "Bearer", expires_in: 3600 }),
    ],
  ])("rejects an invalid token response (%s) before reading identity", async (name, body) => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(body());
    await expect(authorizeGoogle({ ...defaults(), request })).rejects.toMatchObject({
      code: name === "missing scope" ? "permissions" : "unavailable",
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("sanitizes the provider error on a declined consent screen", async () => {
    const request = fakeGoogle();
    await expect(
      authorizeGoogle({
        ...defaults(),
        request,
        openBrowser: async (browser) => {
          const response = callback(new URL(browser));
          response.searchParams.delete("code");
          response.searchParams.set("error", "access_denied");
          response.searchParams.set("error_description", "synthetic-provider-secret");
          await globalThis.fetch(response);
        },
      }),
    ).rejects.toMatchObject({ code: "denied", message: "denied" });
    expect(request).not.toHaveBeenCalled();
  });

  it("closes the loopback when interrupted and distinguishes cancellation from consent denial", async () => {
    const controller = new AbortController();
    const request = fakeGoogle();
    const opened: URL[] = [];
    await expect(
      authorizeGoogle({
        ...defaults(),
        request,
        signal: controller.signal,
        openBrowser: (browser) => {
          opened.push(callback(new URL(browser)));
          controller.abort();
        },
      }),
    ).rejects.toMatchObject({ code: "aborted" });
    expect(opened).toHaveLength(1);
    await expect(globalThis.fetch(String(opened[0]))).rejects.toThrow("fetch failed");
    expect(request).not.toHaveBeenCalled();
  });

  it("uses the Node loader provided by the desktop renderer", async () => {
    const require = vi.fn<(module: string) => { createServer: typeof createServer }>(() => ({
      createServer,
    }));
    vi.stubGlobal("window", { require });
    try {
      await expect(
        authorizeGoogle({ ...defaults(), request: fakeGoogle() }),
      ).resolves.toMatchObject({
        services: ["gmail"],
      });
      expect(require).toHaveBeenCalledWith("http");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not start a browser where the desktop Node loader is absent", async () => {
    const openBrowser = vi.fn<() => void>();
    vi.stubGlobal("window", {});
    try {
      await expect(authorizeGoogle({ ...defaults(), openBrowser })).rejects.toMatchObject({
        code: "unavailable",
      });
      expect(openBrowser).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reports a time limit during token exchange without using any provider data", async () => {
    const clock = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(clock.signal);
    try {
      const request = vi.fn<typeof fetch>().mockImplementation(async () => {
        clock.abort();
        throw new Error("synthetic-provider-secret");
      });
      await expect(authorizeGoogle({ ...defaults(), request })).rejects.toMatchObject({
        code: "timeout",
        message: "timeout",
      });
      expect(request).toHaveBeenCalledTimes(1);
    } finally {
      timeout.mockRestore();
    }
  });

  it("does not start a browser without a configured pilot client and a selected service", async () => {
    const openBrowser = vi.fn<() => void>();
    await expect(
      authorizeGoogle({ ...defaults(), openBrowser, clientId: "" }),
    ).rejects.toMatchObject({
      code: "configuration",
    });
    await expect(
      authorizeGoogle({ ...defaults(), openBrowser, services: [] }),
    ).rejects.toMatchObject({
      code: "configuration",
    });
    expect(openBrowser).not.toHaveBeenCalled();
  });

  it("revokes only the supplied session token and keeps it out of the endpoint URL", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response());
    await revokeGoogle(ACCESS_TOKEN, new AbortController().signal, request);
    expect(request).toHaveBeenCalledWith(
      REVOKE_URL,
      expect.objectContaining({ method: "POST", redirect: "error" }),
    );
    const [, options] = request.mock.calls[0] ?? [];
    const body = options?.body as URLSearchParams;
    expect(body.get("token")).toBe(ACCESS_TOKEN);
  });

  it("sanitizes an unsuccessful revocation", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(Response.error());
    await expect(
      revokeGoogle(ACCESS_TOKEN, new AbortController().signal, request),
    ).rejects.toMatchObject({
      code: "unavailable",
      message: "unavailable",
    });
  });
});

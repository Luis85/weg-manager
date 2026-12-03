import { EventEmitter } from "node:events";
import type { RequestOptions } from "node:https";
import { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { desktopGoogleRequest } from "../../../../src/infrastructure/obsidian/google/google-auth-network";

const TOKEN_URL = "https://oauth2.googleapis.com/token";

const desktopHttps = (statusCode: number, reply = "", pending = false) => {
  const end = vi.fn<(body: Uint8Array | undefined) => void>();
  const dial = (
    _url: URL,
    options: RequestOptions,
    respond: (response: Readable & { statusCode: number }) => void,
  ) => {
    const handle = new EventEmitter();
    const abort = () => handle.emit("error", new Error("transport cancelled"));
    options.signal?.addEventListener("abort", abort, { once: true });
    return Object.assign(handle, {
      end: (body: Uint8Array | undefined) => {
        end(body);
        if (!pending) {
          options.signal?.removeEventListener("abort", abort);
          respond(Object.assign(Readable.from([Buffer.from(reply)]), { statusCode }));
        }
      },
    });
  };
  const request = vi.fn<typeof dial>(dial);
  const require = vi.fn<(module: string) => { request: typeof request }>(() => ({ request }));
  vi.stubGlobal("window", { require });
  return { request, end, require };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Google desktop HTTPS transport", () => {
  it("uses the desktop HTTPS client with a form body and a bounded signal", async () => {
    const { request, end, require } = desktopHttps(200, '{"accepted":true}');
    const response = await desktopGoogleRequest(TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({ code: "synthetic-authorization-code" }),
    });
    expect(await response.json()).toEqual({ accepted: true });
    expect(require).toHaveBeenCalledWith("https");
    const [url, options] = request.mock.calls[0] ?? [];
    expect(url?.href).toBe(TOKEN_URL);
    expect(options?.method).toBe("POST");
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    expect(options?.headers).toMatchObject({
      "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
      "content-length": "33",
    });
    expect(new TextDecoder().decode(end.mock.calls[0]?.[0])).toBe(
      "code=synthetic-authorization-code",
    );
  });

  it("preserves binary request bytes and provider authorization denial", async () => {
    const { request, end } = desktopHttps(403, '{"error":"synthetic-private-diagnostic"}');
    const response = await desktopGoogleRequest(
      "https://www.googleapis.com/upload/drive/v3/files",
      {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: new Blob([new Uint8Array([0, 0xff, 0x80])]),
      },
    );
    expect(response.status).toBe(403);
    expect(await response.text()).toBe("");
    expect(Array.from(end.mock.calls[0]?.[0] ?? [])).toEqual([0, 0xff, 0x80]);
    expect(request.mock.calls[0]?.[1].headers).toMatchObject({
      "content-type": "application/octet-stream",
    });
  });

  it("preserves the approved Gmail JSON and exact UTF-8 byte length for a system HTTPS request", async () => {
    const { request, end } = desktopHttps(200, '{"id":"synthetic-remote-id"}');
    const url = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
    const body = '{"raw":"Überprüfung"}';
    const response = await desktopGoogleRequest(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer synthetic-access-token",
      },
      body,
    });
    expect(await response.json()).toEqual({ id: "synthetic-remote-id" });
    expect(request.mock.calls[0]?.[1].headers).toMatchObject({
      "content-length": String(new TextEncoder().encode(body).byteLength),
      authorization: "Bearer synthetic-access-token",
      "content-type": "application/json",
    });
    expect(new TextDecoder().decode(end.mock.calls[0]?.[0])).toBe(body);
  });

  it("represents an empty successful revocation response without synthesizing provider data", async () => {
    desktopHttps(204);
    const response = await desktopGoogleRequest("https://oauth2.googleapis.com/revoke", {
      method: "POST",
    });
    expect(response.ok).toBe(true);
    expect(await response.text()).toBe("");
  });

  it("fails safely before requesting an OAuth endpoint without the desktop HTTPS host", async () => {
    vi.stubGlobal("window", {});
    await expect(desktopGoogleRequest(TOKEN_URL, { method: "POST" })).rejects.toThrow(
      "unavailable",
    );
  });

  it("allows creating an app-owned Drive folder and rejects browsing the personal root", async () => {
    const { request } = desktopHttps(200, '{"ownedByMe":true}');
    const url = "https://www.googleapis.com/drive/v3/files?fields=id,mimeType,ownedByMe,driveId";
    await expect(desktopGoogleRequest(url, { method: "POST" })).resolves.toMatchObject({
      status: 200,
    });
    await expect(
      desktopGoogleRequest("https://www.googleapis.com/drive/v3/files/root"),
    ).rejects.toThrow("unavailable");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("rejects a reply over the response byte limit", async () => {
    desktopHttps(200, "x".repeat(1_000_001));
    await expect(desktopGoogleRequest(TOKEN_URL, { method: "POST" })).rejects.toThrow(
      "unavailable",
    );
  });

  it("refuses a redirect after an opaque request without attempting the redirect target", async () => {
    const { request } = desktopHttps(307);
    await expect(desktopGoogleRequest(TOKEN_URL, { method: "POST" })).rejects.toThrow(
      "unavailable",
    );
    expect(request).toHaveBeenCalledTimes(1);
  });

  it.each([
    "https://oauth2.googleapis.com.example.invalid/token",
    "http://oauth2.googleapis.com/token",
    "https://oauth2.googleapis.com:444/token",
    "https://local:password@oauth2.googleapis.com/token",
    "https://oauth2.googleapis.com/token#credential-fragment",
    "https://oauth2.googleapis.com/wrong-path",
    "https://oauth2.googleapis.com/token?access_token=synthetic-private-diagnostic",
    "https://www.googleapis.com/drive/v3/files/my-file/permissions?fields=id&fields=emailAddress",
    "https://www.googleapis.com/drive/v3/files/my-file%2fpermissions/permissions",
  ])("rejects a destination outside the fixed Google HTTPS origins (%s)", async (url) => {
    const { request } = desktopHttps(200);
    await expect(desktopGoogleRequest(url, { method: "POST" })).rejects.toThrow("unavailable");
    expect(request).not.toHaveBeenCalled();
  });

  it("aborts an in-flight response when the caller cancels", async () => {
    const { request } = desktopHttps(200, "", true);
    const controller = new AbortController();
    const pending = desktopGoogleRequest(TOKEN_URL, {
      method: "POST",
      signal: controller.signal,
    });
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    controller.abort();
    await expect(pending).rejects.toThrow("unavailable");
  });
});

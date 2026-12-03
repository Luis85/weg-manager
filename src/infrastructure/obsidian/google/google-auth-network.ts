import type { IncomingMessage } from "node:http";

type Https = Pick<typeof import("node:https"), "request">;
type HttpsLoader = (module: "https") => Https;
type Payload = { readonly bytes: Uint8Array; readonly contentType: string };

const ENDPOINTS = new Map<string, readonly string[]>([
  ["POST https://oauth2.googleapis.com/token", []],
  ["POST https://oauth2.googleapis.com/revoke", []],
  ["GET https://openidconnect.googleapis.com/v1/userinfo", []],
  ["POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send", []],
  ["POST https://www.googleapis.com/drive/v3/files", ["fields"]],
  ["POST https://www.googleapis.com/upload/drive/v3/files", ["uploadType", "fields"]],
]);
const DRIVE_PERMISSIONS =
  /^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/[\w-]{1,256}\/permissions$/u;
const PERMISSION_QUERY = new Map<string, readonly string[]>([
  ["GET", ["fields", "includePermissionsForView", "pageToken"]],
  ["POST", ["fields", "sendNotificationEmail"]],
]);
const RESPONSE_LIMIT = 1_000_000;
const utf8 = new TextEncoder();

const unavailable = () => new Error("unavailable");

const loadHttps = async (): Promise<Https> => {
  if (typeof window === "undefined") return import("node:https");
  const load = (window as { require?: HttpsLoader }).require;
  if (load === undefined) throw unavailable();
  return load("https");
};

const approvedParameters = (url: URL, method: string) => {
  const endpoint = url.origin + url.pathname;
  const allowed = DRIVE_PERMISSIONS.test(endpoint)
    ? PERMISSION_QUERY.get(method)
    : ENDPOINTS.get(`${method} ${endpoint}`);
  if (allowed === undefined) return false;
  const keys = [...url.searchParams.keys()];
  return keys.length === new Set(keys).size && keys.every((key) => allowed.includes(key));
};

const approvedUrl = (target: RequestInfo | URL, method: string) => {
  if (typeof target !== "string" && !(target instanceof URL)) throw unavailable();
  const url = new URL(target);
  if (url.username || url.password || url.hash) throw unavailable();
  if (!approvedParameters(url, method)) throw unavailable();
  return url;
};

const bodyBytes = async (body: BodyInit | null | undefined): Promise<Payload | undefined> => {
  if (body === undefined || body === null) return undefined;
  if (body instanceof Blob) {
    return { bytes: new Uint8Array(await body.arrayBuffer()), contentType: body.type };
  }
  if (body instanceof URLSearchParams) {
    return {
      bytes: utf8.encode(body.toString()),
      contentType: "application/x-www-form-urlencoded;charset=UTF-8",
    };
  }
  if (typeof body === "string")
    return { bytes: utf8.encode(body), contentType: "text/plain;charset=UTF-8" };
  throw unavailable();
};

const requestHeaders = (init: HeadersInit | undefined, payload: Payload | undefined) => {
  const headers = new Headers(init);
  if (payload === undefined) return Object.fromEntries(headers);
  headers.set("Content-Length", String(payload.bytes.length));
  if (!headers.has("Content-Type") && payload.contentType)
    headers.set("Content-Type", payload.contentType);
  return Object.fromEntries(headers);
};

const readBytes = async (reply: IncomingMessage) => {
  const chunks: Uint8Array[] = [];
  let length = 0;
  for await (const chunk of reply as AsyncIterable<unknown>) {
    if (!ArrayBuffer.isView(chunk)) throw unavailable();
    length += chunk.byteLength;
    if (length > RESPONSE_LIMIT) throw unavailable();
    chunks.push(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
};

const asResponse = async (reply: IncomingMessage) => {
  const status = reply.statusCode ?? 500;
  if (status < 200 || status >= 300 || status === 204 || status === 205) {
    reply.destroy();
    if (status < 200 || (status >= 300 && status < 400)) throw unavailable();
    return new Response(null, { status });
  }
  return new Response(await readBytes(reply), { status });
};

const requestSignal = (caller: AbortSignal | null | undefined) => {
  const deadline = AbortSignal.timeout(30_000);
  return caller === undefined || caller === null ? deadline : AbortSignal.any([caller, deadline]);
};

/** Performs direct HTTPS with no ambient cookies, redirects or unbounded response bodies. */
export const desktopGoogleRequest: typeof fetch = async (target, init) => {
  try {
    const method = init?.method ?? "GET";
    const url = approvedUrl(target, method);
    const signal = requestSignal(init?.signal);
    signal.throwIfAborted();
    const { request } = await loadHttps();
    const payload = await bodyBytes(init?.body);
    const headers = requestHeaders(init?.headers, payload);
    return await new Promise<Response>((resolve, reject) => {
      const handle = request(url, { method, headers, signal }, (reply) => {
        asResponse(reply).then(resolve, reject);
      });
      handle.once("error", reject);
      handle.end(payload?.bytes);
    });
  } catch {
    // Transport errors can contain request data or environment details.
    throw unavailable();
  }
};

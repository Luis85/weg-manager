import type { GoogleFile, GoogleWrite } from "../../../application/google";

type WriteIssue = "authorization" | "rejected" | "uncertain" | "unverified-target";
type FailedWrite = { readonly status: "failed" | "unknown"; readonly reason: WriteIssue };

type HttpResult = { readonly status: "confirmed"; readonly value: unknown } | FailedWrite;

export const rejectedWrite = { status: "failed", reason: "rejected" } as const;
export const unknownWrite = { status: "unknown", reason: "uncertain" } as const;

export function googleObject(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function googleIdentifier(value: unknown): string | undefined {
  return typeof value === "string" && /^[\w-]{1,256}$/u.test(value) ? value : undefined;
}

export function googleAddress(address: string): boolean {
  return (
    address.length <= 254 && /^[a-z\d.!#$%&'*+/=?^_`{|}~-]+@[a-z\d.-]+\.[a-z\d-]+$/iu.test(address)
  );
}

export function googleRecipients(addresses: readonly string[]): boolean {
  return addresses.length > 0 && addresses.length <= 25 && addresses.every(googleAddress);
}

export function googleFiles(files: readonly GoogleFile[]): boolean {
  return (
    files.length <= 5 &&
    files.reduce((total, file) => total + file.bytes.byteLength, 0) <= 18_000_000 &&
    files.every(
      ({ name, bytes }) => name.length > 0 && name.length <= 255 && bytes.byteLength <= 5_000_000,
    )
  );
}

function classifyHttp(status: number): FailedWrite {
  if (status === 401 || status === 403) return { status: "failed", reason: "authorization" };
  if (status === 408 || status === 425 || status === 429) return unknownWrite;
  return status >= 400 && status < 500 ? rejectedWrite : unknownWrite;
}

export function googleIdResult(result: HttpResult): GoogleWrite {
  if (result.status !== "confirmed") return result;
  const id = googleIdentifier(googleObject(result.value)?.id);
  return id === undefined ? unknownWrite : { status: "confirmed", value: { id } };
}

export function googleRequest(token: string, request: typeof fetch) {
  return async (url: string, options: RequestInit = {}): Promise<HttpResult> => {
    const headers = new Headers(options.headers);
    headers.set("Authorization", `Bearer ${token}`);
    try {
      const response = await request(url, {
        ...options,
        headers,
        method: options.method ?? "GET",
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
      });
      if (!response.ok) return classifyHttp(response.status);
      return { status: "confirmed", value: (await response.json()) as unknown };
    } catch {
      return unknownWrite;
    }
  };
}

export type GoogleRequest = ReturnType<typeof googleRequest>;

export function googlePost(body: object): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

import type { IncomingMessage, Server, ServerResponse } from "node:http";

type Callback = { readonly redirectUri: string; readonly code: string };
type Options = {
  readonly state: string;
  readonly signal: AbortSignal;
  readonly openBrowser: (redirectUri: string) => void | Promise<void>;
  readonly completeMessage?: string | undefined;
};
type HttpLoader = (module: "http") => Pick<typeof import("node:http"), "createServer">;

const HOST = "127.0.0.1";

const loadHttp = async () => {
  if (typeof window === "undefined") return import("node:http");
  // Obsidian's Electron renderer exposes Node through its desktop host.
  const load = (window as { require?: HttpLoader }).require;
  if (load === undefined) throw new Error("unavailable");
  return load("http");
};

const localRedirect = (server: Server): URL => {
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("unavailable");
  return new URL(`http://${HOST}:${String(address.port)}/`);
};

const queryOf = (request: IncomingMessage, redirect: URL) => {
  const target = request.url ?? "";
  if (
    request.method !== "GET" ||
    request.headers.host !== redirect.host ||
    !target.startsWith("/?")
  ) {
    return undefined;
  }
  return new URLSearchParams(target.slice(2));
};

const callbackValue = (query: URLSearchParams, name: string) => {
  const fields = query.getAll(name);
  return fields.length === 1 ? fields[0] : undefined;
};

const reply = (response: ServerResponse, status: number) =>
  response.writeHead(status, {
    "Cache-Control": "no-store",
    Connection: "close",
    "Content-Type": "text/plain; charset=utf-8",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  });

const replyToValidCallback = (
  response: ServerResponse,
  message: string | undefined,
  finished: () => void,
) => {
  reply(response, message === undefined ? 204 : 200).end(message, finished);
};

const waitForCallback = (server: Server, options: Options) =>
  new Promise<Callback | undefined>((resolve, reject) => {
    const { state, signal, openBrowser, completeMessage } = options;
    const abort = () => reject(new Error("aborted"));

    const examine = (request: IncomingMessage, response: ServerResponse) => {
      const redirect = localRedirect(server);
      const query = queryOf(request, redirect);
      if (query === undefined || callbackValue(query, "state") !== state) {
        reply(response, 400).end();
        return;
      }

      const code = callbackValue(query, "code");
      const providerError = callbackValue(query, "error");
      if ((code === undefined) === (providerError === undefined) || code === "") {
        reply(response, 400).end();
        return;
      }

      replyToValidCallback(response, completeMessage, () => {
        resolve(code === undefined ? undefined : { redirectUri: redirect.href, code });
      });
    };

    server.on("request", examine);
    server.on("error", reject);
    server.once("close", () => signal.removeEventListener("abort", abort));
    signal.addEventListener("abort", abort, { once: true });
    server.listen(0, HOST, () => {
      Promise.resolve()
        .then(() => signal.throwIfAborted())
        .then(() => openBrowser(localRedirect(server).href))
        .catch(reject);
    });
  });

/** Listening and callback processing end before the authorization code is exchanged. */
export const receiveGoogleCallback = async (options: Options): Promise<Callback | undefined> => {
  const { createServer } = await loadHttp();
  options.signal.throwIfAborted();
  const server = createServer();
  try {
    return await waitForCallback(server, options);
  } finally {
    server.close();
    server.closeAllConnections();
  }
};

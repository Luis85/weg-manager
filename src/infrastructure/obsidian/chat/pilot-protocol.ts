import { chatError, type ChatError } from "../../../application/chat";

type Data = Readonly<Record<string, unknown>>;
type Event =
  | { kind: "init"; value: Data }
  | { kind: "text" | "result"; text: string }
  | { kind: "error"; reason: ChatError["reason"] }
  | { kind: "ignore" };

const ignore = { kind: "ignore" } as const;
const blocked = { kind: "error", reason: "unavailable" } as const;
const malformed = { kind: "error", reason: "network" } as const;
const limit = { kind: "error", reason: "limit" } as const;
const toolTypes = /tool_use|tool_result|^input_json_delta$/u;
const object = (value: unknown): Data | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Data)
    : undefined;
const empty = (value: unknown): boolean => Array.isArray(value) && value.length === 0;
const normalize = (path: string): string => path.replaceAll("/", "\\").toLowerCase();

const ready = (data: Data, version: string, cwd: string): boolean =>
  data["apiKeySource"] === "none" &&
  data["claude_code_version"] === version &&
  typeof data["cwd"] === "string" &&
  normalize(data["cwd"]) === normalize(cwd) &&
  empty(data["tools"]) &&
  empty(data["plugins"]) &&
  empty(data["mcp_servers"]);

const isTool = (value: unknown): boolean => {
  const type = object(value)?.["type"];
  return typeof type === "string" && toolTypes.test(type);
};

const textOf = (event: Data, delta: Data | undefined): Event => {
  if (delta === undefined) return ignore;
  const text = delta["text"];
  return event["type"] === "content_block_delta" &&
    delta["type"] === "text_delta" &&
    typeof text === "string"
    ? { kind: "text", text }
    : ignore;
};

const partial = (message: Data): Event => {
  if (message["parent_tool_use_id"] !== null) return blocked;
  const event = object(message["event"]);
  if (event === undefined) return malformed;
  const delta = object(event["delta"]);
  return isTool(event["content_block"]) || isTool(delta) ? blocked : textOf(event, delta);
};

const hasTools = (message: Data): boolean => {
  const blocks = object(message["message"])?.["content"];
  return Array.isArray(blocks) && blocks.some(isTool);
};

const limitSubtypes = new Set(["error_max_turns", "error_max_budget_usd"]);
const limitStops = new Set(["max_tokens", "model_context_window_exceeded"]);
const reachedLimit = ({ api_error_status, subtype, stop_reason }: Data) =>
  api_error_status === 429 ||
  (typeof subtype === "string" && limitSubtypes.has(subtype)) ||
  (typeof stop_reason === "string" && limitStops.has(stop_reason));

const resultOf = (message: Data): Event => {
  const status = message["api_error_status"];
  if (reachedLimit(message)) return limit;
  if (status === 401 || status === 403 || message["deferred_tool_use"] !== undefined)
    return blocked;
  const result = message["result"];
  return message["subtype"] === "success" &&
    message["is_error"] === false &&
    typeof result === "string"
    ? { kind: "result", text: result }
    : malformed;
};

const system = (message: Data): Event => {
  const subtype = message["subtype"];
  if (subtype === "init") return { kind: "init", value: message };
  return typeof subtype === "string" && /^hook_|^model_refusal_fallback$/u.test(subtype)
    ? blocked
    : ignore;
};

const content = (message: Data): Event => (hasTools(message) ? blocked : ignore);
const assistant = (message: Data): Event => {
  if (hasTools(message)) return blocked;
  const error = message["error"];
  return error === "rate_limit" || error === "max_output_tokens" ? limit : ignore;
};

const quota = (message: Data): Event => {
  const info = object(message["rate_limit_info"]);
  if (info === undefined) return malformed;
  return info["status"] === "rejected" || info["errorCode"] === "credits_required" ? limit : ignore;
};

const forbidden = /tool_use|^hook_|^tool_progress$|^control_request$/u;
const readers = new Map<string, (event: Data) => Event>([
  ["system", system],
  ["stream_event", partial],
  ["assistant", assistant],
  ["user", content],
  ["result", resultOf],
  ["rate_limit_event", quota],
]);
const parse = (line: string): Event => {
  const message = object(JSON.parse(line) as unknown);
  if (message === undefined) return malformed;
  const type = message["type"];
  if (typeof type !== "string") return malformed;
  if (forbidden.test(type)) return blocked;
  return readers.get(type)?.(message) ?? ignore;
};

/** Emits response text only. Structured diagnostics and CLI account fields never leave the parser. */
export const chatPilotProtocol = (
  version: string,
  cwd: string,
  emit: (text: string) => void,
  fail: (error: ChatError) => void,
) => {
  let initialized = false;
  let finished = false;
  let streamed = false;
  const start = (value: Data): void => {
    if (initialized || !ready(value, version, cwd)) fail(chatError("unavailable"));
    else initialized = true;
  };
  const text = (value: string): void => {
    if (!initialized || finished) fail(chatError("network"));
    else if (value !== "") {
      streamed = true;
      emit(value);
    }
  };
  const result = (value: string): void => {
    if (!initialized || finished) fail(chatError("network"));
    else {
      finished = true;
      if (!streamed && value !== "") emit(value);
    }
  };
  const handle = (event: Event): void => {
    switch (event.kind) {
      case "init":
        return start(event.value);
      case "text":
        return text(event.text);
      case "result":
        return result(event.text);
      case "error":
        return fail(chatError(event.reason));
      case "ignore":
        return;
    }
  };
  return {
    complete: () => initialized && finished,
    line(raw: string): void {
      if (raw.trim() === "") return;
      try {
        handle(parse(raw));
      } catch {
        fail(chatError("network"));
      }
    },
  };
};

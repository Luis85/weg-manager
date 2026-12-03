export { chatModule, CHAT } from "./module";
export { chatContextOptions, prepareChatPrompt } from "./context";
export { saveChatConversation } from "./conversation";
export { chatError, type ChatError } from "./errors";
export {
  ChatPilotHost,
  chatPilotAvailable,
  chatPilotReceipt,
  chatPilotReceiptChanges,
  inspectChatPilot,
  offlineChatPilotHost,
  prepareChatPilot,
  runChatPilot,
  type ChatPilotExcerpt,
  type ChatPilotPreview,
  type ChatPilotReadiness,
  type ChatPilotReceipt,
} from "./pilot";
export {
  ChatRuntime,
  chatRuntimeStatus,
  inspectChatRuntime,
  offlineChatRuntime,
  runChat,
} from "./runtime";
export {
  ChatRuntimeProbe,
  classifyChatAuth,
  parseChatVersion,
  unsupportedChatRuntimeProbe,
  type ChatProbeAuth,
  type ChatProbeReport,
} from "./runtime-probe";
export type { ChatContextChoice, ChatPreview, ChatTurn } from "./types";

import type { ChatError } from "../../../shared/chats.ts";
import { HttpError } from "../../http/router.ts";

const statusOf: Readonly<Record<ChatError, number>> = {
  "chat-not-found": 404,
  "already-answered": 409,
  "not-now": 409,
  "file-too-big": 413,
  "folder-missing": 409,
};

// An error answer whose message is the reason code, so the page shows its own text for it.
export function chatError(reason: ChatError): HttpError {
  return new HttpError(statusOf[reason], reason);
}

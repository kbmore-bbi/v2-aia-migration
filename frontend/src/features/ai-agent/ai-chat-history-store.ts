import type { StoredChatSession } from "@/features/ai-agent/ai-chat-session-utils";

/**
 * The only place AI chat history is read or written. History lives in this
 * browser for now; when the backend stores chats, replace these two functions
 * with API calls and the side panel and AI Agent page follow automatically.
 */

export const AI_CHAT_SESSIONS_STORAGE_KEY = "sttm-ai-chat-sessions";
export const MAX_STORED_CHAT_SESSIONS = 30;

function storageKey(scope: string) {
  return `${AI_CHAT_SESSIONS_STORAGE_KEY}::${scope || "anonymous::new::new"}`;
}

export function loadStoredChatSessions(scope: string): StoredChatSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(scope));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredChatSession[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistChatSessions(scope: string, sessions: StoredChatSession[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      storageKey(scope),
      JSON.stringify(sessions.slice(0, MAX_STORED_CHAT_SESSIONS)),
    );
  } catch {
    // Ignore quota errors in mock/dev mode.
  }
}

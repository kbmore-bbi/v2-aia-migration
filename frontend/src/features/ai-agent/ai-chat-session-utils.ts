import { loadStoredChatSessions } from "@/features/ai-agent/ai-chat-history-store";
import type { ChatMessage } from "@/features/sttm/types/sttm.types";

export type StoredChatSession = {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
  /** Backend conversation the chat belongs to, so a reopened chat continues it. */
  logicalConversationId?: string | null;
};

export type ChatSessionGroup = {
  label: string;
  sessions: StoredChatSession[];
};

export function createChatSessionId() {
  return `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function deriveSessionTitle(messages: ChatMessage[]) {
  const userMessage = messages.find((message) => message.role === "user");
  if (!userMessage?.content.trim()) return "New chat";
  const trimmed = userMessage.content.trim();
  return trimmed.length > 56 ? `${trimmed.slice(0, 56)}…` : trimmed;
}

export function formatSessionRelativeTime(timestamp: number) {
  const diffMs = Date.now() - timestamp;
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Today / Yesterday / Older, newest first, empty groups left out. */
export function groupSessionsByRecency(sessions: StoredChatSession[]): ChatSessionGroup[] {
  const todayStart = startOfDay(new Date());
  const yesterdayStart = startOfDay(new Date(todayStart - 1));

  const today: StoredChatSession[] = [];
  const yesterday: StoredChatSession[] = [];
  const older: StoredChatSession[] = [];

  const sorted = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt);
  for (const session of sorted) {
    if (session.updatedAt >= todayStart) today.push(session);
    else if (session.updatedAt >= yesterdayStart) yesterday.push(session);
    else older.push(session);
  }

  return [
    { label: "TODAY", sessions: today },
    { label: "YESTERDAY", sessions: yesterday },
    { label: "OLDER", sessions: older },
  ].filter((group) => group.sessions.length > 0);
}

/** Load agent-page chat sessions keyed by project id (includes `"general"`). */
export function loadAgentSessionsByProjectId(
  userId: string | null | undefined,
  projectIds: string[],
): Record<string, StoredChatSession[]> {
  const uid = userId?.trim() || "anonymous";
  const keys = Array.from(new Set(["general", ...projectIds.filter(Boolean)]));
  const result: Record<string, StoredChatSession[]> = {};
  for (const projectId of keys) {
    result[projectId] = loadStoredChatSessions(`${uid}::${projectId}::agent`);
  }
  return result;
}

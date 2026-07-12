"use client";

import { Dispatch, SetStateAction, useEffect, useMemo, useRef, useState } from "react";
import { useAuthStore } from "@/lib/stores/authStore";

export type AgentRunRecord = Record<string, unknown>;

export type PersistentChatMessage = {
  id: string;
  role: string;
  content: string;
  timestamp?: Date | string;
  agentRun?: AgentRunRecord | null;
};

type StoredChat<TMessage extends PersistentChatMessage> = {
  messages?: TMessage[];
  conversationId?: string;
  lastAgentRun?: AgentRunRecord | null;
};

type PersistentAgentChatOptions<TMessage extends PersistentChatMessage> = {
  scope: string;
  initialMessages: TMessage[];
};

type PersistentAgentChatState<TMessage extends PersistentChatMessage> = {
  messages: TMessage[];
  setMessages: Dispatch<SetStateAction<TMessage[]>>;
  conversationId: string | undefined;
  setConversationId: Dispatch<SetStateAction<string | undefined>>;
  lastAgentRun: AgentRunRecord | null;
  setLastAgentRun: Dispatch<SetStateAction<AgentRunRecord | null>>;
  rememberAgentRun: (run: AgentRunRecord | null) => void;
  fallbackStructuredRun: AgentRunRecord | null;
  clearLocalChat: () => void;
};

const STRUCTURED_RENDER_TYPES = new Set(["roadmap", "job_matches", "shortlist", "interview_kit"]);

function isStructuredAgentRun(run: AgentRunRecord | null | undefined) {
  return Boolean(run?.uiPayload && typeof run.renderType === "string" && STRUCTURED_RENDER_TYPES.has(run.renderType));
}

function normalizeMessageIds<TMessage extends PersistentChatMessage>(messages: TMessage[]) {
  const seen = new Map<string, number>();
  return messages.map((message, index) => {
    const baseId = String(message.id || `${message.role || "message"}-${index + 1}`);
    const count = seen.get(baseId) ?? 0;
    seen.set(baseId, count + 1);
    if (count === 0) return { ...message, id: baseId };
    return { ...message, id: `${baseId}-${count + 1}` };
  }) as TMessage[];
}

function reviveMessages<TMessage extends PersistentChatMessage>(messages: TMessage[] | undefined, fallback: TMessage[]) {
  if (!Array.isArray(messages) || !messages.length) return normalizeMessageIds(fallback);
  return normalizeMessageIds(messages.map((message) => ({
    ...message,
    timestamp: message.timestamp ? new Date(message.timestamp) : undefined,
  })) as TMessage[]);
}

function compactText(value: unknown, maxLength = 1200) {
  const text = String(value ?? "").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}

export function createPersistentMessageId(role: string) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${role}-${crypto.randomUUID()}`;
  }
  return `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function summarizeAgentRunForContext(run: AgentRunRecord | null | undefined) {
  if (!run || typeof run !== "object") return null;
  const payload = run.uiPayload && typeof run.uiPayload === "object" ? run.uiPayload as Record<string, unknown> : {};
  const renderType = typeof run.renderType === "string" ? run.renderType : undefined;
  if (renderType === "roadmap") {
    const weeks = Array.isArray(payload.weeks) ? payload.weeks as Record<string, unknown>[] : [];
    return {
      renderType,
      answer: compactText(run.answer, 1000),
      title: payload.title,
      durationWeeks: payload.durationWeeks,
      focusAreas: Array.isArray(payload.focusAreas) ? payload.focusAreas.slice(0, 12) : [],
      weekThemes: weeks.map((week) => week?.theme).filter(Boolean).slice(0, 12),
      projects: weeks
        .map((week) => week?.project)
        .filter(Boolean)
        .slice(0, 8),
    };
  }
  if (renderType === "job_matches" || renderType === "shortlist") {
    const matches = Array.isArray(payload.matches) ? payload.matches : Array.isArray(payload.candidates) ? payload.candidates : [];
    return {
      renderType,
      answer: compactText(run.answer, 1000),
      matches: matches.slice(0, 10).map((item) => {
        if (!item || typeof item !== "object") return item;
        const row = item as Record<string, unknown>;
        return {
          title: row.title ?? row.role,
          companyName: row.companyName ?? row.company,
          score: row.score ?? row.matchScore,
          matchedSkills: Array.isArray(row.matchedSkills) ? row.matchedSkills.slice(0, 8) : [],
          missingSkills: Array.isArray(row.missingSkills) ? row.missingSkills.slice(0, 8) : [],
        };
      }),
    };
  }
  return {
    renderType: renderType ?? "markdown",
    answer: compactText(run.answer, 1000),
  };
}

export function buildLocalAgentContext<TMessage extends PersistentChatMessage>(
  messages: TMessage[],
  fallbackStructuredRun: AgentRunRecord | null,
) {
  const recentMessages = messages.slice(-8).map((message) => ({
    role: message.role,
    content: compactText(message.content, 900),
    agentSummary: summarizeAgentRunForContext(message.agentRun),
  }));
  return {
    recentMessages,
    lastStructuredAgentRun: summarizeAgentRunForContext(fallbackStructuredRun),
  };
}

export function usePersistentAgentChat<TMessage extends PersistentChatMessage>({
  scope,
  initialMessages,
}: PersistentAgentChatOptions<TMessage>): PersistentAgentChatState<TMessage> {
  const user = useAuthStore((state) => state.user);
  const storageKey = useMemo(() => `hireos:${scope}:${user?.id ?? "anon"}:agent-chat`, [scope, user?.id]);
  const initialMessagesRef = useRef(initialMessages);
  const [messages, setMessages] = useState<TMessage[]>(initialMessages);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [lastAgentRun, setLastAgentRun] = useState<AgentRunRecord | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) {
        setMessages(initialMessagesRef.current);
        setConversationId(undefined);
        setLastAgentRun(null);
        setHydrated(true);
        return;
      }
      const stored = JSON.parse(raw) as StoredChat<TMessage>;
      setMessages(reviveMessages(stored.messages, initialMessagesRef.current));
      setConversationId(stored.conversationId);
      setLastAgentRun(stored.lastAgentRun ?? null);
    } catch {
      setMessages(initialMessagesRef.current);
      setConversationId(undefined);
      setLastAgentRun(null);
    } finally {
      setHydrated(true);
    }
  }, [storageKey]);

  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    const payload: StoredChat<TMessage> = {
      messages,
      conversationId,
      lastAgentRun,
    };
    window.localStorage.setItem(storageKey, JSON.stringify(payload));
  }, [conversationId, hydrated, lastAgentRun, messages, storageKey]);

  const fallbackStructuredRun = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const run = messages[index]?.agentRun;
      if (isStructuredAgentRun(run)) return run ?? null;
    }
    return isStructuredAgentRun(lastAgentRun) ? lastAgentRun : null;
  }, [lastAgentRun, messages]);

  const clearLocalChat = () => {
    setMessages(normalizeMessageIds(initialMessagesRef.current));
    setConversationId(undefined);
    setLastAgentRun(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(storageKey);
    }
  };

  return {
    messages,
    setMessages,
    conversationId,
    setConversationId,
    lastAgentRun,
    setLastAgentRun,
    rememberAgentRun: setLastAgentRun,
    fallbackStructuredRun,
    clearLocalChat,
  };
}

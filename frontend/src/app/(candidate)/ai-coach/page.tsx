"use client";

import { useState, useRef, useEffect } from "react";
import { aiApi } from "@/lib/api/ai";
import { AgentRunRecord, buildLocalAgentContext, createPersistentMessageId, usePersistentAgentChat } from "@/lib/hooks/usePersistentAgentChat";
import { GlassCard } from "@/components/layout/GlassCard";
import { DeepAgentPayload, DeepAgentTrace } from "@/components/ai/DeepAgentTrace";
import { toast } from "sonner";
import { Send, Bot, User, RotateCcw } from "lucide-react";

interface Message {
  id: string;
  role: "user" | "ai";
  content: string;
  timestamp: Date;
  agentRun?: AgentRunRecord | null;
}

const suggestedPrompts = [
  { icon: "🧠", text: "What skills should I learn to increase my salary?", label: "Skills" },
  { icon: "📄", text: "Analyze my resume and give me specific improvements", label: "Resume" },
  { icon: "✉️", text: "Write a cover letter for a job", label: "Cover Letter" },
  { icon: "💼", text: "Am I ready for senior-level roles?", label: "Career Advice" },
  { icon: "🎯", text: "Find backend engineering jobs matching my skills", label: "Job Search" },
  { icon: "🎤", text: "How should I prepare for my next interview?", label: "Interview Prep" },
];

const FormattedMessage = ({ content, isUser }: { content: string; isUser: boolean }) => {
  const format = (text: string) => {
    if (isUser) return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br/>");
    return text
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      // Headers
      .replace(/^### (.*?)$/gm, '<p style="font-size:0.9rem;font-weight:600;color:#FE019A;margin:0.75rem 0 0.25rem;letter-spacing:0.02em;">$1</p>')
      .replace(/^## (.*?)$/gm, '<p style="font-size:1rem;font-weight:600;color:#f0f0f0;margin:0.75rem 0 0.375rem;">$1</p>')
      // Bold and italic
      .replace(/\*\*(.*?)\*\*/g, '<strong style="color:#FE019A;font-weight:600;">$1</strong>')
      .replace(/\*(.*?)\*/g, '<em style="color:rgba(240,240,240,0.9);font-style:italic;">$1</em>')
      // Bullet lists
      .replace(/^- (.*?)$/gm, '<li style="margin-left:1.25rem;list-style-type:disc;margin-bottom:0.35rem;color:rgba(240,240,240,0.9);">$1</li>')
      // Numbered lists
      .replace(/^\d+\. (.*?)$/gm, '<li style="margin-left:1.25rem;list-style-type:decimal;margin-bottom:0.35rem;color:rgba(240,240,240,0.9);">$1</li>')
      // Paragraph breaks
      .replace(/\n\n/g, '</p><p style="margin:0.6rem 0;">')
      .replace(/\n/g, '<br/>');
  };
  return (
    <div
      style={{ fontSize: "0.875rem", fontWeight: 300, lineHeight: 1.7, color: isUser ? "#fff" : "rgba(240,240,240,0.95)", margin: 0 }}
      dangerouslySetInnerHTML={{ __html: format(content) }}
    />
  );
};

export default function AICoachPage() {
  const {
    messages,
    setMessages,
    conversationId,
    setConversationId,
    lastAgentRun,
    rememberAgentRun,
    fallbackStructuredRun,
    clearLocalChat,
  } = usePersistentAgentChat<Message>({
    scope: "candidate-ai-coach",
    initialMessages: [
    {
      id: "welcome",
      role: "ai",
      content: "Hello! I'm your **HireOS AI Career Coach** — and I know all about you.\n\nI have access to your **resume, skills, work history, and job applications**. Ask me anything:\n\n- What skills should you learn next?\n- Am I ready for senior roles?\n- **Write a cover letter** for any available job\n- How to improve your resume\n- Interview preparation tailored to your background\n\nWhat can I help you with today?",
      timestamp: new Date(),
    },
  ]});
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (content: string) => {
    if (!content.trim() || isLoading) return;
    const trimmed = content.trim();
    const context = buildLocalAgentContext(messages, fallbackStructuredRun);
    const userMsg: Message = { id: createPersistentMessageId("user"), role: "user", content: trimmed, timestamp: new Date() };
    setMessages((p) => [...p, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const result = await aiApi.deepAgentChat({ message: trimmed, threadId: conversationId, context }) as Record<string, unknown>;
      rememberAgentRun(result);
      if (result?.threadId) setConversationId(result.threadId as string);
      // Try multiple response fields in order of preference
      const responseText = (result?.answer ?? result?.message ?? result?.reply ?? result?.data) as string | undefined;
      const aiMsg: Message = {
        id: createPersistentMessageId("ai"),
        role: "ai",
        content: responseText?.toString() ?? "I'm processing your request. Please ensure the AI service is running.",
        timestamp: new Date(),
        agentRun: result?.uiPayload ? result : null,
      };
      setMessages((p) => [...p, aiMsg]);
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(apiMsg ?? "AI Coach unavailable — ensure AI-Service is running on port 8000");
      setMessages((p) => [...p, {
        id: createPersistentMessageId("ai"),
        role: "ai",
        content: apiMsg ?? "I'm currently unavailable. Please ensure the AI-Service is running on port 8000.",
        timestamp: new Date(),
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const clearChatHistory = async () => {
    if (isLoading) return;
    setIsLoading(true);
    try {
      await aiApi.clearDeepAgentHistory();
      clearLocalChat();
      setInput("");
      toast.success("Started a new chat. Previous chat context was cleared.");
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { error?: { message?: string; details?: string } } } })?.response?.data?.error;
      toast.error(apiMsg?.details ?? apiMsg?.message ?? "Could not clear backend chat history. Try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mx-auto grid h-[calc(100dvh-3.5rem)] max-w-[1320px] gap-5 px-6 py-8 xl:grid-cols-[minmax(0,1fr)_390px]">
    <div style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
      {/* Header */}
      <div style={{ marginBottom: "1.5rem", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <div style={{ width: 36, height: 36, borderRadius: "50%", background: "rgba(254,1,154,0.15)", border: "1px solid rgba(254,1,154,0.3)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Bot size={16} color="#FE019A" strokeWidth={1.5} />
          </div>
          <div>
            <h1 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.2rem", letterSpacing: "-0.02em", color: "#f0f0f0" }}>
              AI Career Coach
            </h1>
            <p style={{ fontSize: "0.72rem", color: "rgba(240,240,240,0.4)", display: "flex", alignItems: "center", gap: "0.3rem" }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#22c55e", display: "inline-block" }} />
              Online
            </p>
          </div>
          </div>
          <button
            type="button"
            onClick={clearChatHistory}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-light text-white/55 transition hover:border-[#FE019A]/35 hover:bg-[#FE019A]/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            title="Clear chat history and start a new conversation"
          >
            <RotateCcw size={13} />
            New chat
          </button>
        </div>
      </div>

      {/* Suggested prompts (only when 1 message) */}
      {messages.length === 1 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem", marginBottom: "1.5rem", flexShrink: 0 }}>
          {suggestedPrompts.map((prompt) => (
            <button
              key={prompt.text}
              onClick={() => sendMessage(prompt.text)}
              style={{
                background: "linear-gradient(135deg, rgba(254,1,154,0.1) 0%, rgba(254,1,154,0.02) 100%)",
                border: "1px solid rgba(254,1,154,0.25)",
                borderRadius: "10px",
                padding: "0.5rem 1rem",
                fontSize: "0.78rem",
                fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif",
                color: "rgba(240,240,240,0.85)",
                cursor: "pointer",
                transition: "all 0.2s ease-in-out",
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "rgba(254,1,154,0.18)";
                e.currentTarget.style.color = "#fff";
                e.currentTarget.style.transform = "translateY(-1px)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "linear-gradient(135deg, rgba(254,1,154,0.1) 0%, rgba(254,1,154,0.02) 100%)";
                e.currentTarget.style.color = "rgba(240,240,240,0.85)";
                e.currentTarget.style.transform = "none";
              }}
            >
              <span style={{ fontSize: "0.85rem" }}>{prompt.icon}</span>
              <span>{prompt.text}</span>
            </button>
          ))}
        </div>
      )}

      {/* Messages */}
      <GlassCard variant="lg" style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div ref={containerRef} style={{ flex: 1, overflowY: "auto", padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
          {messages.map((msg) => (
            <div key={msg.id} className="chat-bubble" style={{ display: "flex", gap: "0.625rem", alignItems: "flex-start", flexDirection: msg.role === "user" ? "row-reverse" : "row" }}>
              {/* Avatar */}
              <div style={{
                width: 28,
                height: 28,
                borderRadius: "50%",
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: msg.role === "ai" ? "rgba(254,1,154,0.15)" : "rgba(255,255,255,0.08)",
                border: msg.role === "ai" ? "1px solid rgba(254,1,154,0.25)" : "1px solid rgba(255,255,255,0.1)",
              }}>
                {msg.role === "ai" ? <Bot size={12} color="#FE019A" /> : <User size={12} color="rgba(240,240,240,0.6)" />}
              </div>

              {/* Bubble */}
              <div
                style={{
                  maxWidth: "85%",
                  padding: "1rem 1.25rem",
                  borderRadius: "1.25rem",
                  background: msg.role === "user" ? "#FE019A" : "rgba(255,255,255,0.03)",
                  border: msg.role === "user" ? "none" : "1px solid rgba(255,255,255,0.08)",
                  borderBottomRightRadius: msg.role === "user" ? "0.25rem" : "1.25rem",
                  borderBottomLeftRadius: msg.role === "user" ? "1.25rem" : "0.25rem",
                  color: msg.role === "user" ? "#fff" : "inherit",
                  boxShadow: msg.role === "user" ? "0 4px 15px rgba(254,1,154,0.25)" : "none",
                }}
              >
                <FormattedMessage content={msg.content} isUser={msg.role === "user"} />
                {msg.role === "ai" && msg.agentRun && (
                  <DeepAgentPayload run={msg.agentRun} />
                )}
                <p style={{ fontSize: "0.62rem", color: msg.role === "user" ? "rgba(255,255,255,0.6)" : "rgba(240,240,240,0.3)", marginTop: "0.375rem", textAlign: msg.role === "user" ? "right" : "left" }}>
                  {msg.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
          ))}

          {/* Loading indicator */}
          {isLoading && (
            <div style={{ display: "flex", gap: "0.625rem", alignItems: "center" }}>
              <div style={{ width: 28, height: 28, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(254,1,154,0.15)", border: "1px solid rgba(254,1,154,0.25)" }}>
                <Bot size={12} color="#FE019A" />
              </div>
              <div className="bubble-ai" style={{ display: "flex", gap: "0.375rem", alignItems: "center", padding: "0.75rem 1rem" }}>
                {[0, 1, 2].map((i) => (
                  <div key={i} style={{ width: 6, height: 6, borderRadius: "50%", background: "#FE019A", animation: `bounce 1.2s ease infinite ${i * 0.2}s` }} />
                ))}
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div style={{ marginTop: "1rem", flexShrink: 0, paddingBottom: "1rem" }}>
        <GlassCard style={{ padding: "0.5rem", borderRadius: "999px", display: "flex", gap: "0.5rem", alignItems: "center", border: "1px solid rgba(254,1,154,0.2)", background: "rgba(0,0,0,0.4)" }}>
          <form onSubmit={handleSubmit} style={{ display: "flex", width: "100%", alignItems: "center" }}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask me anything about your career, resume, or jobs..."
              style={{
                flex: 1,
                background: "transparent",
                border: "none",
                outline: "none",
                color: "#f0f0f0",
                fontSize: "0.9rem",
                padding: "0.5rem 1rem",
                fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif",
                fontWeight: 300,
              }}
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              style={{
                width: 40,
                height: 40,
                borderRadius: "50%",
                background: input.trim() && !isLoading ? "linear-gradient(135deg, #FE019A 0%, #D40081 100%)" : "rgba(255,255,255,0.05)",
                border: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: input.trim() && !isLoading ? "pointer" : "not-allowed",
                transition: "all 0.2s",
                boxShadow: input.trim() && !isLoading ? "0 4px 12px rgba(254,1,154,0.4)" : "none",
                flexShrink: 0,
              }}
            >
              <Send size={16} color={input.trim() && !isLoading ? "#fff" : "rgba(240,240,240,0.2)"} style={{ marginLeft: "-2px" }} />
            </button>
          </form>
        </GlassCard>
        <div style={{ textAlign: "center", marginTop: "0.75rem", fontSize: "0.65rem", color: "rgba(240,240,240,0.3)" }}>
          HireOS AI can make mistakes. Consider verifying important information.
        </div>
      </div>
      </GlassCard>

      <style>{`
        @keyframes bounce {
          0%, 80%, 100% { transform: translateY(0); opacity: 0.5; }
          40% { transform: translateY(-6px); opacity: 1; }
        }
      `}</style>
    </div>
    <div className="min-h-0 overflow-auto">
      <DeepAgentTrace run={lastAgentRun?.uiPayload ? lastAgentRun : fallbackStructuredRun ?? lastAgentRun} />
    </div>
    </div>
  );
}

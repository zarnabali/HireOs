"use client";

import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { aiApi } from "@/lib/api/ai";
import { recruiterApi } from "@/lib/api/recruiter";
import type { NormalizedJob } from "@/lib/api/normalizers";
import { GlassCard } from "@/components/layout/GlassCard";
import { toast } from "sonner";
import { Bot, BriefcaseBusiness, ListChecks, Search, Send, Sparkles, UserRound, type LucideIcon } from "lucide-react";

type Message = {
  id: string;
  role: "user" | "ai";
  content: string;
};

const suggestedPrompts = [
  "Show me the strongest applicants for my open jobs.",
  "Which candidates are missing Kubernetes or AWS?",
  "Generate a shortlist for the most active role.",
  "What interview focus should I use for top candidates?",
  "Compare my top candidates by evidence and risk.",
];

type MetricItem = {
  label: string;
  value: number;
  Icon: LucideIcon;
};

function responseText(result: unknown) {
  const obj = result && typeof result === "object" ? result as Record<string, unknown> : {};
  return String(obj.message ?? obj.reply ?? "I processed the request, but no message was returned.");
}

export default function AIRecruiterPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "ai",
      content: "I can search scoped applicants, explain shortlist decisions, compare candidates, and create interview focus areas using your recruiter jobs and applications.",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messageIdRef = useRef(0);

  const { data: jobsData } = useQuery({
    queryKey: ["recruiter-jobs", "ai-recruiter"],
    queryFn: () => recruiterApi.listJobs({ limit: 50 }),
  });

  const jobs: NormalizedJob[] = jobsData?.data ?? [];
  const openJobs = jobs.filter((job) => job.status === "open").length;
  const totalApplicants = jobs.reduce((sum, job) => sum + (Number(job.applicantCount) || 0), 0);
  const metrics: MetricItem[] = [
    { label: "Jobs", value: jobs.length, Icon: BriefcaseBusiness },
    { label: "Open", value: openJobs, Icon: ListChecks },
    { label: "Applicants", value: totalApplicants, Icon: UserRound },
  ];

  const sendMessage = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || isLoading) return;
    messageIdRef.current += 1;
    setMessages((current) => [...current, { id: `user-${messageIdRef.current}`, role: "user", content: trimmed }]);
    setInput("");
    setIsLoading(true);

    try {
      const result = await aiApi.recruiterChat({
        message: trimmed,
        context: {
          openJobs,
          totalApplicants,
          visibleJobs: jobs.slice(0, 8).map((job) => ({ id: job.id, title: job.title, applicantCount: job.applicantCount, status: job.status })),
        },
      });
      messageIdRef.current += 1;
      setMessages((current) => [...current, { id: `ai-${messageIdRef.current}`, role: "ai", content: responseText(result) }]);
    } catch {
      toast.error("AI Recruiter unavailable. Make sure backend and AI-Service are running.");
      messageIdRef.current += 1;
      setMessages((current) => [...current, {
        id: `ai-${messageIdRef.current}`,
        role: "ai",
        content: "I could not reach the recruiter AI service. Check that the backend can reach AI-Service, then try again.",
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mx-auto grid h-[calc(100dvh-3.5rem)] max-w-[1320px] gap-5 px-6 py-8 xl:grid-cols-[360px_1fr]">
      <div className="space-y-5 overflow-auto pr-1">
        <GlassCard style={{ padding: "1.35rem", background: "linear-gradient(135deg, rgba(254,1,154,0.12), rgba(255,255,255,0.03) 55%, rgba(125,211,252,0.045))" }}>
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#FE019A]/25 bg-[#FE019A]/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.12em] text-[#FE019A]">
            <Bot size={12} />
            Recruiter agent
          </div>
          <h1 className="text-3xl font-light leading-tight tracking-[-0.04em] text-white">
            Ask hiring questions with <em className="text-[#FE019A]">scoped context</em>
          </h1>
          <p className="mt-3 text-sm font-light leading-6 text-white/45">
            The backend attaches your company jobs and applicants before AI-Service responds. No frontend direct AI-Service calls.
          </p>
        </GlassCard>

        <div className="grid grid-cols-3 gap-2">
          {metrics.map(({ label, value, Icon }) => (
            <GlassCard key={label} style={{ padding: "1rem" }}>
              <Icon size={14} className="mb-3 text-[#FE019A]" />
              <div className="text-2xl font-light text-white">{value}</div>
              <div className="text-[0.65rem] uppercase tracking-[0.1em] text-white/35">{label}</div>
            </GlassCard>
          ))}
        </div>

        <GlassCard style={{ padding: "1.25rem" }}>
          <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
            <Search size={14} className="text-[#FE019A]" />
            Prompt starters
          </div>
          <div className="flex flex-col gap-2">
            {suggestedPrompts.map((prompt) => (
              <button key={prompt} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3 text-left text-sm font-light text-white/65 transition hover:border-[#FE019A]/35 hover:bg-[#FE019A]/[0.06]" onClick={() => sendMessage(prompt)}>
                {prompt}
              </button>
            ))}
          </div>
        </GlassCard>
      </div>

      <GlassCard variant="lg" style={{ display: "flex", minHeight: 0, flexDirection: "column", overflow: "hidden" }}>
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-light text-white">
              <Sparkles size={15} className="text-[#FE019A]" />
              Hiring assistant
            </div>
            <div className="mt-1 text-xs text-white/35">Search, shortlist, compare, and interview focus</div>
          </div>
          <span className="chip chip-green">Scoped</span>
        </div>

        <div className="flex-1 space-y-4 overflow-auto p-5">
          {messages.map((message) => (
            <div key={message.id} className={message.role === "user" ? "ml-auto max-w-[78%]" : "mr-auto max-w-[82%]"}>
              <div className={message.role === "user" ? "bubble-user" : "bubble-ai"}>
                <div className="whitespace-pre-wrap text-sm font-light leading-6 text-white/85">{message.content}</div>
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="bubble-ai mr-auto flex w-fit items-center gap-2">
              <Bot size={14} className="text-[#FE019A]" />
              <span className="text-sm font-light text-white/55">Thinking with recruiter context...</span>
            </div>
          )}
        </div>

        <form onSubmit={(event) => { event.preventDefault(); sendMessage(input); }} className="flex gap-3 border-t border-white/[0.06] p-4">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            className="input-field"
            placeholder="Ask about applicants, missing skills, shortlist, or interview focus"
            disabled={isLoading}
          />
          <button className="btn-primary px-4" disabled={isLoading || !input.trim()}>
            <Send size={15} />
          </button>
        </form>
      </GlassCard>
    </div>
  );
}

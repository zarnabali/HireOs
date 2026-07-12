"use client";

import {
  Bot,
  BrainCircuit,
  CheckCircle2,
  Database,
  FileText,
  GitBranch,
  ListChecks,
  Network,
  Route,
  Search,
  Sparkles,
  Target,
  UsersRound,
  Wrench,
} from "lucide-react";
import { GlassCard } from "@/components/layout/GlassCard";

type AgentRun = {
  runId?: string;
  intent?: string;
  renderType?: string;
  uiPayload?: Record<string, unknown>;
  contextSummary?: string;
  plan?: Array<Record<string, unknown>>;
  trace?: Array<Record<string, unknown>>;
  confidence?: number;
  memoryUpdated?: boolean;
};

type GraphNode = {
  id: string;
  label: string;
  agent: string;
  tool?: string;
  summary: string;
  status: string;
  icon: "root" | "profile" | "job" | "match" | "shortlist" | "interview" | "memory" | "final";
};

const TOOL_BY_ICON: Record<GraphNode["icon"], string> = {
  root: "planner_router",
  profile: "load_user_profile",
  job: "load_job_context",
  match: "run_job_matcher",
  shortlist: "score_and_rank_candidates",
  interview: "generate_interview_kit",
  memory: "context_memory",
  final: "compose_structured_response",
};

function text(value: unknown, fallback = "") {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function list(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function number(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function stableKey(prefix: string, item: Record<string, unknown>, index: number) {
  return [
    prefix,
    text(item.id),
    text(item.candidateId),
    text(item.resumeId),
    text(item.jobId),
    text(item.name),
    text(item.jobTitle),
    index,
  ]
    .filter(Boolean)
    .join("-");
}

function nodeIcon(icon: GraphNode["icon"]) {
  const className = "text-[#FE019A]";
  if (icon === "root") return <BrainCircuit size={15} className={className} />;
  if (icon === "profile") return <FileText size={15} className={className} />;
  if (icon === "job") return <Database size={15} className={className} />;
  if (icon === "match") return <Target size={15} className={className} />;
  if (icon === "shortlist") return <ListChecks size={15} className={className} />;
  if (icon === "interview") return <Search size={15} className={className} />;
  if (icon === "memory") return <Sparkles size={15} className={className} />;
  return <CheckCircle2 size={15} className={className} />;
}

function inferIcon(step: Record<string, unknown>, index: number): GraphNode["icon"] {
  const haystack = `${step.id ?? ""} ${step.title ?? ""} ${step.agent ?? ""} ${step.summary ?? ""}`.toLowerCase();
  if (index === 0) return "root";
  if (haystack.includes("profile") || haystack.includes("resume")) return "profile";
  if (haystack.includes("match") || haystack.includes("score")) return "match";
  if (haystack.includes("shortlist") || haystack.includes("applicant")) return "shortlist";
  if (haystack.includes("interview")) return "interview";
  if (haystack.includes("job") || haystack.includes("jd")) return "job";
  if (haystack.includes("memory")) return "memory";
  return "final";
}

function toolName(step: Record<string, unknown>, icon: GraphNode["icon"]) {
  return text(step.tool, TOOL_BY_ICON[icon]);
}

function graphNodes(run: AgentRun): GraphNode[] {
  const plan = list(run.plan);
  const trace = list(run.trace);
  const completedIcons = new Set(
    trace.map((evt, index) => inferIcon(evt as Record<string, unknown>, index + 1))
  );

  const root: GraphNode = {
    id: "root",
    label: "Root Agent",
    agent: "HireOS Deep Agent",
    tool: TOOL_BY_ICON.root,
    summary: "Interprets the request, plans the workflow, delegates to subagents, and composes the final answer.",
    status: "completed",
    icon: "root",
  };

  const planned = plan.map((step, index) => {
    const item = step as Record<string, unknown>;
    const title = text(item.title, `Step ${index + 1}`);
    const icon = inferIcon(item, index + 1);
    const traceMatch = trace.find((evt) => {
      const eventObj = evt as Record<string, unknown>;
      return text(eventObj.label).toLowerCase().includes(title.toLowerCase().split(" ")[0] ?? "");
    }) as Record<string, unknown> | undefined;
    return {
      id: text(item.id, `step_${index + 1}`),
      label: title,
      agent: text(item.agent, "Subagent"),
      tool: toolName(item, icon),
      summary: text(item.summary || traceMatch?.summary, "This subagent contributes context or analysis to the final answer."),
      status: traceMatch || completedIcons.has(icon) ? "completed" : text(item.status, "planned"),
      icon,
    } satisfies GraphNode;
  });

  const traceOnly = trace
    .filter((evt) => {
      const item = evt as Record<string, unknown>;
      const node = text(item.node);
      return node && !planned.some((step) => step.agent.toLowerCase().includes(node.replace(/_/g, " ").toLowerCase()));
    })
    .slice(0, 4)
    .map((evt, index) => {
      const item = evt as Record<string, unknown>;
      const icon = inferIcon({ title: item.label, agent: item.node, summary: item.summary }, index + planned.length + 1);
      return {
        id: `trace_${index}`,
        label: text(item.label, "Agent event"),
        agent: text(item.node, "Tool node").replace(/_/g, " "),
        tool: TOOL_BY_ICON[icon],
        summary: text(item.summary),
        status: text(item.status, "completed"),
        icon,
      } satisfies GraphNode;
    });

  const final: GraphNode = {
    id: "final",
    label: "Final Response",
    agent: "Answer Composer",
    tool: TOOL_BY_ICON.final,
    summary: `Prepared a ${text(run.renderType, "structured")} frontend response with evidence and confidence.`,
    status: "completed",
    icon: "final",
  };

  return [root, ...planned, ...traceOnly, final];
}

function AgentGraph({ run }: { run: AgentRun }) {
  const nodes = graphNodes(run);
  return (
    <div className="relative">
      <div className="absolute left-[1.15rem] top-8 h-[calc(100%-4rem)] w-px bg-gradient-to-b from-[#FE019A]/50 via-white/10 to-transparent" />
      <div className="space-y-3">
        {nodes.map((node, index) => (
          <div key={`${node.id}-${index}`} className="relative flex gap-3">
            <div className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#FE019A]/25 bg-[#12000b] shadow-[0_0_24px_rgba(254,1,154,0.18)]">
              {nodeIcon(node.icon)}
            </div>
            <div className="min-w-0 flex-1 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-light text-white">{node.label}</div>
                  <div className="mt-1 text-[0.63rem] uppercase tracking-[0.12em] text-[#FE019A]">{node.agent}</div>
                </div>
                <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-0.5 text-[0.6rem] uppercase tracking-[0.08em] text-emerald-200/80">
                  {node.status}
                </span>
              </div>
              {node.tool && (
                <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-black/25 px-2 py-1 text-[0.64rem] text-white/45">
                  <Wrench size={11} className="text-[#FE019A]" />
                  {node.tool}
                </div>
              )}
              <div className="mt-2 text-xs font-light leading-5 text-white/42">{node.summary}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DeepAgentTrace({ run }: { run?: AgentRun | null }) {
  if (!run) {
    return (
      <GlassCard style={{ padding: "1.25rem" }}>
        <div className="flex items-center gap-2 text-sm font-light text-white/60">
          <Bot size={15} className="text-[#FE019A]" />
          Deep agent graph will appear after a run.
        </div>
      </GlassCard>
    );
  }

  const trace = list(run.trace);
  const confidence = Math.round(number(run.confidence, 0) * 100);

  return (
    <div className="space-y-4">
      <GlassCard style={{ padding: "1.15rem", background: "linear-gradient(135deg, rgba(254,1,154,0.12), rgba(255,255,255,0.025))" }}>
        <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
          <GitBranch size={14} className="text-[#FE019A]" />
          Deep agent harness
        </div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xl font-light text-white">{text(run.intent, "agent_run").replace(/_/g, " ")}</div>
            <div className="mt-2 text-xs font-light leading-5 text-white/45">{text(run.contextSummary, "The root agent will show loaded context here.")}</div>
          </div>
          <div className="rounded-2xl border border-[#FE019A]/25 bg-[#FE019A]/10 px-3 py-2 text-right">
            <div className="text-lg font-light text-[#FE019A]">{confidence || 72}%</div>
            <div className="text-[0.6rem] uppercase tracking-[0.1em] text-white/35">confidence</div>
          </div>
        </div>
      </GlassCard>

      <GlassCard style={{ padding: "1.15rem" }}>
        <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
          <Network size={14} className="text-[#FE019A]" />
          Root agent graph
        </div>
        <AgentGraph run={run} />
      </GlassCard>

      <GlassCard style={{ padding: "1.15rem" }}>
        <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
          <Route size={14} className="text-[#FE019A]" />
          Execution events
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
            <div className="text-2xl font-light text-white">{trace.length}</div>
            <div className="text-[0.62rem] uppercase tracking-[0.1em] text-white/35">events</div>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
            <div className="text-2xl font-light text-white">{list(run.plan).length}</div>
            <div className="text-[0.62rem] uppercase tracking-[0.1em] text-white/35">planned</div>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
            <div className="text-2xl font-light text-white">{run.memoryUpdated ? "Yes" : "No"}</div>
            <div className="text-[0.62rem] uppercase tracking-[0.1em] text-white/35">memory</div>
          </div>
        </div>
        <div className="mt-3 space-y-2">
          {trace.slice(-6).map((evt, index) => {
            const item = evt as Record<string, unknown>;
            return (
              <div key={`${item.id ?? index}`} className="flex gap-3 rounded-2xl border border-white/[0.06] bg-black/20 p-3">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#FE019A]" />
                <div>
                  <div className="text-sm font-light text-white">{text(item.label, "Agent step")}</div>
                  <div className="mt-1 text-xs font-light leading-5 text-white/42">{text(item.summary)}</div>
                  <div className="mt-2 text-[0.62rem] uppercase tracking-[0.1em] text-white/25">{text(item.node, "node")}</div>
                </div>
              </div>
            );
          })}
        </div>
      </GlassCard>
    </div>
  );
}

export function DeepAgentPayload({ run }: { run?: AgentRun | null }) {
  if (!run?.uiPayload) return null;
  const renderType = run.renderType;

  if (renderType === "roadmap") {
    const weeks = list(run.uiPayload.weeks);
    const eligibleJobs = list(run.uiPayload.eligibleJobsAfterRoadmap);
    return (
      <div className="mt-4 grid gap-3">
        {weeks.map((week, index) => {
          const item = week as Record<string, unknown>;
          const project = (item.project ?? {}) as Record<string, unknown>;
          return (
            <div key={index} className="rounded-2xl border border-[#FE019A]/15 bg-[#FE019A]/[0.035] p-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-light text-white">Week {String(item.week ?? index + 1)}</div>
                <Sparkles size={14} className="text-[#FE019A]" />
              </div>
              <div className="mt-1 text-lg font-light text-[#FE019A]">{text(item.theme, "Focus")}</div>
              <ul className="mt-3 space-y-1 text-sm font-light leading-6 text-white/65">
                {list(item.actions).map((action, actionIndex) => <li key={actionIndex}>- {String(action)}</li>)}
              </ul>
              {text(project.name) ? (
                <div className="mt-3 rounded-xl border border-white/[0.07] bg-black/25 p-3">
                  <div className="text-[0.62rem] uppercase tracking-[0.12em] text-white/35">project</div>
                  <div className="mt-1 text-sm font-light text-white">{text(project.name)}</div>
                  <div className="mt-1 text-xs font-light leading-5 text-white/45">{text(project.deliverable)}</div>
                </div>
              ) : null}
              <div className="mt-3 rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2 text-xs font-light text-white/35">
                Proof: {text(item.proof, "Project evidence and interview notes.")}
              </div>
            </div>
          );
        })}
        {eligibleJobs.length ? (
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
            <div className="flex items-center gap-2 text-sm font-light text-white">
              <Target size={15} className="text-[#FE019A]" />
              Jobs you can target after this roadmap
            </div>
            <div className="mt-3 grid gap-2">
              {eligibleJobs.map((job, index) => {
                const item = job as Record<string, unknown>;
                return (
                  <div key={index} className="rounded-xl border border-white/[0.06] bg-black/25 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-light text-white">{text(item.title, "Target job")}</div>
                        <div className="mt-1 text-xs font-light text-white/40">{text(item.companyName, "Company")}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-light text-[#FE019A]">{String(item.projectedScore ?? 0)}%</div>
                        <div className="text-[0.62rem] uppercase tracking-[0.1em] text-white/30">projected</div>
                      </div>
                    </div>
                    <div className="mt-2 text-xs font-light leading-5 text-white/45">{text(item.whyAfterRoadmap)}</div>
                    <div className="mt-2 text-[0.68rem] font-light text-white/35">
                      Current fit {String(item.currentScore ?? 0)}%
                      {list(item.coveredGaps).length ? ` · Covers ${list(item.coveredGaps).slice(0, 3).join(", ")}` : ""}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  if (renderType === "shortlist") {
    const shortlist = run.uiPayload.shortlist as Record<string, unknown> | undefined;
    const candidates = list(shortlist?.candidates);
    return (
      <div className="mt-4 grid gap-3">
        {candidates.slice(0, 5).map((candidate, index) => {
          const item = candidate as Record<string, unknown>;
          const user = (item.candidate ?? {}) as Record<string, unknown>;
          return (
            <div key={index} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-light text-white">{text(user.full_name ?? user.fullName ?? user.email, "Candidate")}</div>
                <span className="text-xl font-light text-[#FE019A]">{String(item.score ?? 0)}</span>
              </div>
              <div className="mt-2 text-xs font-light text-white/45">Matched: {list(item.matchedRequirements).slice(0, 5).join(", ") || "Review evidence"}</div>
              <div className="mt-1 text-xs font-light text-white/35">Focus: {list(item.interviewFocus).slice(0, 4).join(", ") || "Interview fundamentals"}</div>
            </div>
          );
        })}
      </div>
    );
  }

  if (renderType === "job_matches") {
    const matches = list(run.uiPayload.matches);
    return (
      <div className="mt-4 grid gap-3">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3 text-xs font-light text-white/45">
          Showing {matches.length} ranked job{matches.length === 1 ? "" : "s"} from the agent response.
        </div>
        {matches.map((match, index) => {
          const item = match as Record<string, unknown>;
          return (
            <div key={index} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-light text-white">{text(item.title, "Job")}</div>
                  <div className="mt-1 text-xs font-light text-white/40">{text(item.companyName, "Company")}</div>
                </div>
                <span className="text-xl font-light text-[#FE019A]">{String(item.matchScore ?? 0)}%</span>
              </div>
              <div className="mt-2 text-xs font-light text-white/45">{list(item.reasons).join(" ")}</div>
            </div>
          );
        })}
      </div>
    );
  }

  if (renderType === "interview_kit") {
    const questions = list(run.uiPayload.questions);
    const focusAreas = list(run.uiPayload.focusAreas);
    const target = (run.uiPayload.target ?? {}) as Record<string, unknown>;
    return (
      <div className="mt-4 grid gap-3">
        <div className="rounded-2xl border border-[#FE019A]/15 bg-[#FE019A]/[0.045] p-4">
          <div className="text-xs uppercase tracking-[0.12em] text-[#FE019A]">Interview Questions</div>
          <div className="mt-1 text-sm font-light text-white/75">
            {text(target.jobTitle, "Selected role")} · {text(target.candidateName, "top candidate")}
          </div>
          {!!focusAreas.length && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {focusAreas.slice(0, 8).map((focus, index) => (
                <span key={`interview-focus-${String(focus)}-${index}`} className="rounded-full border border-white/[0.08] bg-black/25 px-2 py-1 text-[0.65rem] text-white/45">
                  {String(focus)}
                </span>
              ))}
            </div>
          )}
        </div>
        {questions.slice(0, 6).map((question, index) => {
          const item = question as Record<string, unknown>;
          const rubric = list(item.rubric);
          const signals = list(item.expectedSignals);
          const questionText = text(item.question) || text(item.prompt) || text(item.text) || text(item.title, "Interview question");
          return (
            <div key={stableKey("interview-question", item, index)} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-xs uppercase tracking-[0.1em] text-[#FE019A]">Question {index + 1}</div>
                <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[0.65rem] font-light text-white/45">
                  {text(item.type, "interview")}
                </span>
                {text(item.difficulty) && (
                  <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[0.65rem] font-light text-white/45">
                    {text(item.difficulty)}
                  </span>
                )}
              </div>
              <div className="mt-3 text-sm font-light leading-6 text-white/85">{questionText}</div>
              {text(item.skillTested) && <div className="mt-2 text-xs font-light text-[#FE019A]/80">Tests: {text(item.skillTested)}</div>}
              {!!rubric.length && (
                <div className="mt-3 grid gap-1.5">
                  {rubric.slice(0, 3).map((point, rubricIndex) => (
                    <div key={`rubric-${rubricIndex}-${String(point)}`} className="text-xs font-light leading-5 text-white/45">
                      {String(point)}
                    </div>
                  ))}
                </div>
              )}
              {!!signals.length && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {signals.slice(0, 4).map((signal, signalIndex) => (
                    <span key={`signal-${signalIndex}-${String(signal)}`} className="rounded-full border border-[#FE019A]/15 bg-[#FE019A]/[0.045] px-2 py-1 text-[0.65rem] text-[#FE019A]/80">
                      {String(signal)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  if (renderType === "recruiter_jobs") {
    const jobs = list(run.uiPayload.jobs);
    return (
      <div className="mt-4 grid gap-3">
        <div className="flex items-center justify-between rounded-2xl border border-[#FE019A]/15 bg-[#FE019A]/[0.045] p-4">
          <div>
            <div className="text-xs uppercase tracking-[0.12em] text-[#FE019A]">{text(run.uiPayload.title, "Jobs")}</div>
            <div className="mt-1 text-sm font-light text-white/70">{text(run.uiPayload.summary, `Found ${jobs.length} jobs.`)}</div>
          </div>
          <div className="text-3xl font-light text-[#FE019A]">{jobs.length}</div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {jobs.map((job, index) => {
            const item = job as Record<string, unknown>;
            const skills = list(item.requiredSkills);
            return (
              <div key={`${item.id ?? index}`} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-light text-white">{text(item.title, "Untitled role")}</div>
                    <div className="mt-1 text-xs font-light text-white/40">{text(item.companyName, "Company")}</div>
                  </div>
                  <div className="rounded-full border border-[#FE019A]/25 bg-[#FE019A]/10 px-2.5 py-1 text-xs font-light text-[#FE019A]">
                    {String(item.applicantCount ?? 0)} applicants
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {skills.slice(0, 5).map((skill, skillIndex) => (
                    <span key={`${skill}-${skillIndex}`} className="rounded-full border border-white/[0.08] bg-black/25 px-2 py-1 text-[0.65rem] text-white/45">
                      {String(skill)}
                    </span>
                  ))}
                  {!skills.length && <span className="text-xs text-white/30">No requirements saved</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (renderType === "recruiter_applicants") {
    const candidates = list(run.uiPayload.candidates);
    return (
      <div className="mt-4 grid gap-3">
        <div className="flex items-center gap-2 rounded-2xl border border-[#FE019A]/15 bg-[#FE019A]/[0.045] p-4">
          <UsersRound size={16} className="text-[#FE019A]" />
          <div>
            <div className="text-xs uppercase tracking-[0.12em] text-[#FE019A]">{text(run.uiPayload.title, "Applicants")}</div>
            <div className="mt-1 text-sm font-light text-white/70">{text(run.uiPayload.summary, `Found ${candidates.length} applicants.`)}</div>
          </div>
        </div>
        {candidates.map((candidate, index) => {
          const item = candidate as Record<string, unknown>;
          const skills = list(item.skills);
          const matched = list(item.matchedSkills);
          return (
            <div key={stableKey("recruiter-applicant", item, index)} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-light text-white">{text(item.name, "Candidate")}</div>
                  <div className="mt-1 text-xs font-light text-white/40">{text(item.jobTitle, "Unknown job")} · {text(item.companyName, "Company")}</div>
                </div>
                <div className="shrink-0 text-right">
                  {typeof item.score === "number" ? (
                    <>
                      <div className="text-xl font-light text-[#FE019A]">{String(item.score)}</div>
                      <div className="text-[0.6rem] uppercase tracking-[0.1em] text-white/30">score</div>
                    </>
                  ) : (
                    <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-1 text-[0.65rem] uppercase tracking-[0.08em] text-emerald-200/80">
                      {text(item.status, "applied")}
                    </span>
                  )}
                </div>
              </div>
              <div className="mt-3 text-xs font-light text-white/45">
                Matched evidence: {matched.slice(0, 5).join(", ") || "Score this applicant against a specific job for deeper evidence."}
              </div>
              {list(item.missingSkills).length ? (
                <div className="mt-2 text-xs font-light text-white/35">
                  Missing: {list(item.missingSkills).slice(0, 5).join(", ")}
                </div>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {skills.slice(0, 8).map((skill, skillIndex) => (
                  <span key={`${skill}-${skillIndex}`} className="rounded-full border border-white/[0.08] bg-black/25 px-2 py-1 text-[0.65rem] text-white/45">
                    {String(skill)}
                  </span>
                ))}
                {!skills.length && <span className="text-xs text-white/30">No structured skills saved</span>}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (renderType === "recruiter_skill_gaps") {
    const candidates = list(run.uiPayload.candidates);
    const requested = list(run.uiPayload.requestedSkills);
    return (
      <div className="mt-4 grid gap-3">
        <div className="rounded-2xl border border-yellow-300/15 bg-yellow-300/[0.045] p-4">
          <div className="text-xs uppercase tracking-[0.12em] text-yellow-200/80">{text(run.uiPayload.title, "Skill gaps")}</div>
          <div className="mt-1 text-sm font-light text-white/70">{text(run.uiPayload.summary, "Checked applicant skills.")}</div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {requested.map((skill, index) => (
              <span key={`${skill}-${index}`} className="rounded-full border border-yellow-200/15 bg-black/25 px-2 py-1 text-[0.65rem] text-yellow-100/70">
                {String(skill)}
              </span>
            ))}
          </div>
        </div>
        {candidates.map((candidate, index) => {
          const item = candidate as Record<string, unknown>;
          return (
            <div key={stableKey("recruiter-gap", item, index)} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-light text-white">{text(item.name, "Candidate")}</div>
                <span className="text-xs font-light text-white/35">{text(item.status, "applied")}</span>
              </div>
              <div className="mt-3 text-xs font-light text-white/45">Missing: {list(item.missingSkills).join(", ") || "None"}</div>
              <div className="mt-2 text-xs font-light text-white/30">Current skills: {list(item.currentSkills).slice(0, 8).join(", ") || "No structured skills saved"}</div>
            </div>
          );
        })}
        {!candidates.length && (
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 text-sm font-light text-white/45">
            No candidate gaps found for those skills in the current context.
          </div>
        )}
      </div>
    );
  }

  if (renderType === "recruiter_summary") {
    const stats = (run.uiPayload.stats ?? {}) as Record<string, unknown>;
    const jobs = list(run.uiPayload.jobs);
    return (
      <div className="mt-4 grid gap-3">
        <div className="grid grid-cols-3 gap-2">
          {[
            ["Jobs", stats.jobs],
            ["Applicants", stats.applicants],
            ["Active roles", stats.jobsWithApplicants],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
              <div className="text-2xl font-light text-[#FE019A]">{String(value ?? 0)}</div>
              <div className="mt-1 text-[0.62rem] uppercase tracking-[0.1em] text-white/35">{String(label)}</div>
            </div>
          ))}
        </div>
        {jobs.map((job, index) => {
          const item = job as Record<string, unknown>;
          return (
            <div key={`${item.id ?? index}`} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-light text-white">{text(item.title, "Untitled role")}</div>
                  <div className="mt-1 text-xs text-white/40">{text(item.companyName, "Company")}</div>
                </div>
                <div className="text-xs text-white/35">{String(item.applicantCount ?? 0)} applicants</div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return null;
}

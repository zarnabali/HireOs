"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { aiApi } from "@/lib/api/ai";
import { recruiterApi } from "@/lib/api/recruiter";
import type { NormalizedApplicant, NormalizedJob } from "@/lib/api/normalizers";
import { GlassCard } from "@/components/layout/GlassCard";
import { DeepAgentTrace } from "@/components/ai/DeepAgentTrace";
import { HireOSSelect } from "@/components/ui/hireos-select";
import { toast } from "sonner";
import { BrainCircuit, ClipboardList, FileQuestion, Mic, Sparkles, UserRound } from "lucide-react";

type Question = {
  question?: string;
  type?: string;
  difficulty?: string;
  skillTested?: string;
  rubric?: string[];
  expectedSignals?: string[];
};

function questionsFrom(result: unknown): Question[] {
  const obj = result && typeof result === "object" ? result as Record<string, unknown> : {};
  const data = obj.data && typeof obj.data === "object" ? obj.data as Record<string, unknown> : {};
  const questions = obj.questions ?? data.questions;
  return Array.isArray(questions) ? questions as Question[] : [];
}

export default function RecruiterInterviewsPage() {
  const [selectedJobId, setSelectedJobId] = useState("");
  const [selectedCandidateId, setSelectedCandidateId] = useState("");
  const [difficulty, setDifficulty] = useState("medium");
  const [focusInput, setFocusInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [kit, setKit] = useState<Question[]>([]);
  const [lastAgentRun, setLastAgentRun] = useState<Record<string, unknown> | null>(null);

  const { data: jobsData } = useQuery({
    queryKey: ["recruiter-jobs", "interviews"],
    queryFn: () => recruiterApi.listJobs({ limit: 100 }),
  });

  const jobs: NormalizedJob[] = jobsData?.data ?? [];
  const activeJobId = selectedJobId || jobs[0]?.id || "";
  const activeJob = jobs.find((job) => job.id === activeJobId);
  const jobOptions = jobs.map((job) => ({ value: job.id, label: job.title }));

  const { data: applicants = [] } = useQuery<NormalizedApplicant[]>({
    queryKey: ["job-applicants", activeJobId],
    queryFn: () => recruiterApi.listApplicants(activeJobId),
    enabled: Boolean(activeJobId),
  });

  const selectedApplicant = useMemo(
    () => applicants.find((applicant) => applicant.candidateId === selectedCandidateId) ?? applicants[0],
    [applicants, selectedCandidateId]
  );
  const applicantOptions = applicants
    .filter((applicant) => Boolean(applicant.candidateId))
    .map((applicant) => ({
      value: applicant.candidateId ?? "",
      label: applicant.candidate?.fullName ?? applicant.candidate?.email ?? "Candidate",
    }));

  const generateKit = async () => {
    if (!activeJobId) return;
    setLoading(true);
    try {
      const focusAreas = focusInput.split(",").map((item) => item.trim()).filter(Boolean);
      const result = await aiApi.generateInterview({
        jobId: activeJobId,
        candidateId: selectedApplicant?.candidateId,
        focusAreas,
        difficulty: difficulty as "easy" | "medium" | "hard",
        questionCount: 10,
      });
      const resultObj = result && typeof result === "object" && !Array.isArray(result) ? result as Record<string, unknown> : {};
      const nextQuestions = questionsFrom(result);
      setLastAgentRun(resultObj.agentRun && typeof resultObj.agentRun === "object" ? resultObj.agentRun as Record<string, unknown> : null);
      setKit(nextQuestions);
      toast.success("Interview kit generated");
    } catch {
      toast.error("Interview generation failed. Make sure backend and AI-Service are running.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1260px] px-6 py-8">
      <div className="mb-6 grid gap-4 xl:grid-cols-[1fr_390px]">
        <GlassCard style={{ padding: "1.6rem", background: "linear-gradient(135deg, rgba(254,1,154,0.12), rgba(255,255,255,0.03) 44%, rgba(125,211,252,0.045))" }}>
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#FE019A]/25 bg-[#FE019A]/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.12em] text-[#FE019A]">
            <Mic size={12} />
            Interview generator
          </div>
          <h1 className="text-4xl font-light tracking-[-0.04em] text-white">
            Build interview kits, <em className="text-[#FE019A]">from evidence</em>
          </h1>
          <p className="mt-2 max-w-2xl text-sm font-light leading-6 text-white/45">
            Generate role-specific technical, behavioral, debugging, system-design, and project deep-dive questions using the job description and selected candidate resume.
          </p>
          <button className="btn-primary mt-6" onClick={generateKit} disabled={!activeJobId || loading}>
            <BrainCircuit size={14} />
            {loading ? "Generating..." : "Generate interview kit"}
          </button>
        </GlassCard>

        <GlassCard style={{ padding: "1.35rem" }}>
          <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
            <Sparkles size={14} className="text-[#FE019A]" />
            Kit settings
          </div>
          <div className="space-y-3">
            <HireOSSelect
              value={activeJobId}
              onChange={(nextJobId) => {
                setSelectedJobId(nextJobId);
                setSelectedCandidateId("");
              }}
              options={jobOptions}
              placeholder="Select job"
            />
            <HireOSSelect
              value={selectedApplicant?.candidateId ?? ""}
              onChange={setSelectedCandidateId}
              options={applicantOptions}
              placeholder="Select applicant"
            />
            <HireOSSelect
              value={difficulty}
              onChange={setDifficulty}
              options={[
                { value: "easy", label: "Easy" },
                { value: "medium", label: "Medium" },
                { value: "hard", label: "Hard" },
              ]}
            />
            <input value={focusInput} onChange={(event) => setFocusInput(event.target.value)} className="input-field" placeholder="Focus areas: Kubernetes, APIs, leadership" />
          </div>
        </GlassCard>
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <GlassCard style={{ padding: "1.25rem" }}>
          <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/35">
            <ClipboardList size={14} className="text-[#FE019A]" />
            Job
          </div>
          <div className="text-lg font-light text-white">{activeJob?.title ?? "No job selected"}</div>
          <div className="mt-2 text-xs text-white/42">{activeJob?.seniority ?? "Any seniority"} - {activeJob?.employmentType ?? "full time"}</div>
        </GlassCard>
        <GlassCard style={{ padding: "1.25rem" }}>
          <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/35">
            <UserRound size={14} className="text-[#FE019A]" />
            Candidate
          </div>
          <div className="text-lg font-light text-white">{selectedApplicant?.candidate?.fullName ?? "No applicant selected"}</div>
          <div className="mt-2 text-xs text-white/42">{selectedApplicant?.resume?.title ?? "Resume not linked"}</div>
        </GlassCard>
        <GlassCard style={{ padding: "1.25rem" }}>
          <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/35">
            <FileQuestion size={14} className="text-[#FE019A]" />
            Output
          </div>
          <div className="text-lg font-light text-white">{kit.length || "--"} questions</div>
          <div className="mt-2 text-xs text-white/42">Difficulty: {difficulty}</div>
        </GlassCard>
      </div>

      {lastAgentRun && (
        <div className="mb-5">
          <DeepAgentTrace run={lastAgentRun} />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {kit.length ? kit.map((question, index) => (
          <GlassCard key={`${question.question}-${index}`} style={{ padding: "1.25rem" }}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="chip chip-pink">Q{index + 1}</span>
              <div className="flex gap-2">
                <span className="chip chip-neutral">{question.type ?? "technical"}</span>
                <span className="chip chip-neutral">{question.difficulty ?? difficulty}</span>
              </div>
            </div>
            <div className="text-lg font-light leading-7 text-white">{question.question}</div>
            <div className="mt-4 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
              <div className="mb-2 text-xs uppercase tracking-[0.1em] text-white/35">Expected signals</div>
              <div className="flex flex-wrap gap-2">
                {(question.expectedSignals ?? []).map((signal) => <span key={signal} className="chip chip-green">{signal}</span>)}
                {!(question.expectedSignals ?? []).length && <span className="text-sm text-white/35">No rubric signals returned.</span>}
              </div>
            </div>
          </GlassCard>
        )) : (
          <GlassCard style={{ padding: "4rem", textAlign: "center", gridColumn: "1 / -1" }}>
            <FileQuestion size={42} className="mx-auto mb-4 text-white/20" strokeWidth={1.2} />
            <h2 className="text-2xl font-light text-white">No interview kit yet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm font-light text-white/45">Choose a job, optionally choose an applicant, then generate questions from AI-Service.</p>
          </GlassCard>
        )}
      </div>
    </div>
  );
}

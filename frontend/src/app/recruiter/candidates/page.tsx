"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { aiApi } from "@/lib/api/ai";
import { recruiterApi } from "@/lib/api/recruiter";
import type { NormalizedApplicant, NormalizedJob } from "@/lib/api/normalizers";
import { GlassCard } from "@/components/layout/GlassCard";
import { HireOSSelect } from "@/components/ui/hireos-select";
import { toast } from "sonner";
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  ListChecks,
  Search,
  Sparkles,
  UserRound,
} from "lucide-react";

const statusOptions = [
  { value: "applied", label: "Applied" },
  { value: "screening", label: "Screening" },
  { value: "interview", label: "Interview" },
  { value: "offer", label: "Offer" },
  { value: "hired", label: "Hired" },
  { value: "rejected", label: "Rejected" },
  { value: "withdrawn", label: "Withdrawn" },
];

function scoreColor(score?: number) {
  if (score === undefined) return "rgba(240,240,240,0.35)";
  if (score >= 80) return "#4ade80";
  if (score >= 60) return "#fbbf24";
  return "#f87171";
}

export default function RecruiterCandidatesPage() {
  const qc = useQueryClient();
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [search, setSearch] = useState("");

  const { data: jobsData, isLoading: jobsLoading } = useQuery({
    queryKey: ["recruiter-jobs", "candidate-workspace"],
    queryFn: () => recruiterApi.listJobs({ limit: 100 }),
  });

  const jobs: NormalizedJob[] = jobsData?.data ?? [];
  const activeJobId = selectedJobId || jobs[0]?.id || "";
  const activeJob = jobs.find((job) => job.id === activeJobId);
  const jobOptions = jobs.map((job) => ({ value: job.id, label: job.title }));

  const { data: applicants = [], isLoading: applicantsLoading } = useQuery<NormalizedApplicant[]>({
    queryKey: ["job-applicants", activeJobId],
    queryFn: () => recruiterApi.listApplicants(activeJobId),
    enabled: Boolean(activeJobId),
  });

  const filteredApplicants = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return applicants;
    return applicants.filter((applicant) => {
      const name = applicant.candidate?.fullName?.toLowerCase() ?? "";
      const email = applicant.candidate?.email?.toLowerCase() ?? "";
      const skills = applicant.candidate?.skills?.join(" ").toLowerCase() ?? "";
      return name.includes(q) || email.includes(q) || skills.includes(q);
    });
  }, [applicants, search]);

  const scoreMutation = useMutation({
    mutationFn: () => aiApi.scoreCandidates({ jobId: activeJobId }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["job-applicants", activeJobId] });
      toast.success("AI scoring complete");
    },
    onError: () => toast.error("Scoring failed. Make sure backend and AI-Service are running."),
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ applicationId, status }: { applicationId: string; status: string }) =>
      recruiterApi.updateApplicationStatus(applicationId, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["job-applicants", activeJobId] });
      toast.success("Candidate status updated");
    },
    onError: () => toast.error("Could not update status"),
  });

  const scoredCount = applicants.filter((applicant) => applicant.aiScore?.score !== undefined).length;
  const topApplicants = [...applicants]
    .filter((applicant) => applicant.aiScore?.score !== undefined)
    .sort((a, b) => (b.aiScore?.score ?? 0) - (a.aiScore?.score ?? 0))
    .slice(0, 3);

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-8">
      <div className="mb-6 grid gap-4 xl:grid-cols-[1fr_380px]">
        <GlassCard style={{ padding: "1.6rem", background: "linear-gradient(135deg, rgba(254,1,154,0.12), rgba(255,255,255,0.03) 44%, rgba(125,211,252,0.045))" }}>
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#FE019A]/25 bg-[#FE019A]/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.12em] text-[#FE019A]">
            <UserRound size={12} />
            Candidate intelligence
          </div>
          <h1 className="text-4xl font-light tracking-[-0.04em] text-white">
            Applicant review, <em className="text-[#FE019A]">with evidence</em>
          </h1>
          <p className="mt-2 max-w-2xl text-sm font-light leading-6 text-white/45">
            Review applicants by job, score them against requirements, inspect matched and missing skills, then move candidates through the hiring pipeline.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => scoreMutation.mutate()} disabled={!activeJobId || scoreMutation.isPending}>
              {scoreMutation.isPending ? <Clock size={14} /> : <BrainCircuit size={14} />}
              {scoreMutation.isPending ? "Scoring..." : "Score job applicants"}
            </button>
            <Link href="/recruiter/shortlist" className="btn-ghost">
              <ListChecks size={14} />
              Shortlist board
            </Link>
          </div>
        </GlassCard>

        <GlassCard style={{ padding: "1.35rem" }}>
          <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
            <Sparkles size={14} className="text-[#FE019A]" />
            Review pulse
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              ["Jobs", jobs.length],
              ["Applicants", applicants.length],
              ["Scored", scoredCount],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
                <div className="text-2xl font-light tracking-[-0.05em] text-white">{value}</div>
                <div className="mt-1 text-[0.65rem] uppercase tracking-[0.1em] text-white/35">{label}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-2xl border border-white/[0.06] bg-black/25 p-4">
            <div className="text-xs uppercase tracking-[0.1em] text-white/35">Active job</div>
            <div className="mt-1 text-sm font-light text-white">{activeJob?.title ?? "No job selected"}</div>
          </div>
        </GlassCard>
      </div>

      <div className="mb-5 grid gap-3 lg:grid-cols-[340px_1fr]">
        <HireOSSelect
          value={activeJobId}
          onChange={setSelectedJobId}
          options={jobOptions}
          placeholder={jobsLoading ? "Loading jobs..." : "Select job"}
          disabled={jobsLoading}
        />
        <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4">
          <Search size={15} className="text-white/35" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-0 flex-1 bg-transparent py-3 text-sm font-light text-white outline-none placeholder:text-white/25" placeholder="Search candidate, email, or skill" />
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          {applicantsLoading ? (
            [1, 2, 3].map((item) => <div key={item} className="h-[150px] rounded-[1.25rem] bg-white/[0.04]" style={{ animation: "pulse 1.5s ease infinite" }} />)
          ) : filteredApplicants.length === 0 ? (
            <GlassCard style={{ padding: "3rem", textAlign: "center" }}>
              <p className="text-sm font-light text-white/40">No applicants found for this job.</p>
            </GlassCard>
          ) : (
            filteredApplicants.map((applicant) => {
              const score = applicant.aiScore?.score;
              return (
                <GlassCard key={applicant.id} style={{ padding: "1rem" }}>
                  <div className="grid gap-4 xl:grid-cols-[1fr_180px] xl:items-center">
                    <div className="min-w-0">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <div className="text-lg font-light text-white">{applicant.candidate?.fullName ?? "Candidate"}</div>
                        <span className="chip chip-neutral">{applicant.status ?? "applied"}</span>
                        {score !== undefined && <span className="chip chip-pink">{score}% match</span>}
                      </div>
                      <div className="mb-3 flex flex-wrap gap-3 text-xs text-white/42">
                        <span>{applicant.candidate?.email ?? "Email missing"}</span>
                        <span className="inline-flex items-center gap-1"><FileText size={11} />{applicant.resume?.title ?? "Resume not linked"}</span>
                      </div>
                      <div className="mb-3 flex flex-wrap gap-1.5">
                        {(applicant.candidate?.skills ?? []).slice(0, 10).map((skill) => <span key={skill} className="chip chip-neutral">{skill}</span>)}
                      </div>
                      {applicant.aiScore && (
                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="rounded-2xl border border-green-300/15 bg-green-300/[0.035] p-3">
                            <div className="mb-2 text-[0.65rem] uppercase tracking-[0.1em] text-green-200/60">Matched</div>
                            <div className="flex flex-wrap gap-1.5">
                              {applicant.aiScore.matchedRequirements.slice(0, 6).map((item, index) => <span key={index} className="chip chip-green">{String(item)}</span>)}
                            </div>
                          </div>
                          <div className="rounded-2xl border border-yellow-300/15 bg-yellow-300/[0.035] p-3">
                            <div className="mb-2 text-[0.65rem] uppercase tracking-[0.1em] text-yellow-200/60">Interview focus</div>
                            <div className="flex flex-wrap gap-1.5">
                              {(applicant.aiScore.interviewFocus.length ? applicant.aiScore.interviewFocus : applicant.aiScore.missingRequirements).slice(0, 6).map((item, index) => <span key={index} className="chip chip-yellow">{String(item)}</span>)}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-white/[0.06] bg-black/25 p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-[0.65rem] uppercase tracking-[0.1em] text-white/35">AI score</span>
                        <span className="text-xl font-light" style={{ color: scoreColor(score) }}>{score ?? "--"}</span>
                      </div>
                      <div className="mb-4 h-1.5 rounded-full bg-white/[0.07]">
                        <div className="h-full rounded-full" style={{ width: `${score ?? 0}%`, background: scoreColor(score) }} />
                      </div>
                      <HireOSSelect
                        value={applicant.status ?? "applied"}
                        onChange={(status) => updateStatusMutation.mutate({ applicationId: applicant.id, status })}
                        options={statusOptions}
                        triggerClassName="min-h-0 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </GlassCard>
              );
            })
          )}
        </div>

        <GlassCard className="xl:sticky xl:top-20" style={{ padding: "1.25rem", height: "fit-content" }}>
          <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
            <CheckCircle2 size={14} className="text-[#FE019A]" />
            Top matches
          </div>
          <div className="space-y-3">
            {topApplicants.length ? topApplicants.map((applicant, index) => (
              <div key={applicant.id} className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs text-white/35">0{index + 1}</span>
                  <span className="text-lg font-light text-[#FE019A]">{applicant.aiScore?.score}%</span>
                </div>
                <div className="text-sm font-light text-white">{applicant.candidate?.fullName ?? "Candidate"}</div>
                <div className="mt-1 text-xs text-white/40">{applicant.candidate?.headline ?? applicant.resume?.title ?? "Resume profile"}</div>
              </div>
            )) : (
              <div className="rounded-2xl border border-dashed border-white/[0.08] p-6 text-center text-sm font-light text-white/35">
                <AlertTriangle size={18} className="mx-auto mb-2 text-yellow-300/70" />
                Score applicants to build the top-match board.
              </div>
            )}
            <Link href="/recruiter/interviews" className="btn-ghost w-full">
              Build interview kit
              <ChevronRight size={13} />
            </Link>
          </div>
        </GlassCard>
      </div>
      <style>{`@keyframes pulse { 0%,100% { opacity: 0.6; } 50% { opacity: 0.3; } }`}</style>
    </div>
  );
}

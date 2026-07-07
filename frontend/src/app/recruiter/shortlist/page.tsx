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
import { BrainCircuit, CheckCircle2, ChevronRight, GitCompare, ListChecks, Sparkles, Star, UsersRound } from "lucide-react";

function score(applicant: NormalizedApplicant) {
  return applicant.aiScore?.score ?? 0;
}

function compareLabel(applicant: NormalizedApplicant) {
  const matched = applicant.aiScore?.matchedRequirements.length ?? 0;
  const missing = applicant.aiScore?.missingRequirements.length ?? 0;
  return `${matched} matched / ${missing} gaps`;
}

export default function RecruiterShortlistPage() {
  const qc = useQueryClient();
  const [selectedJobId, setSelectedJobId] = useState("");
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const { data: jobsData } = useQuery({
    queryKey: ["recruiter-jobs", "shortlist"],
    queryFn: () => recruiterApi.listJobs({ limit: 100 }),
  });

  const jobs: NormalizedJob[] = jobsData?.data ?? [];
  const activeJobId = selectedJobId || jobs[0]?.id || "";
  const activeJob = jobs.find((job) => job.id === activeJobId);
  const jobOptions = jobs.map((job) => ({ value: job.id, label: job.title }));

  const { data: applicants = [], isLoading } = useQuery<NormalizedApplicant[]>({
    queryKey: ["job-applicants", activeJobId],
    queryFn: () => recruiterApi.listApplicants(activeJobId),
    enabled: Boolean(activeJobId),
  });

  const rankedApplicants = useMemo(
    () => [...applicants].sort((a, b) => score(b) - score(a)),
    [applicants]
  );
  const topFive = rankedApplicants.slice(0, 5);
  const compared = rankedApplicants.filter((applicant) => compareIds.includes(applicant.id)).slice(0, 3);

  const scoreMutation = useMutation({
    mutationFn: () => aiApi.scoreCandidates({ jobId: activeJobId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["job-applicants", activeJobId] });
      toast.success("Shortlist scores refreshed");
    },
    onError: () => toast.error("Scoring failed. Make sure AI-Service is running."),
  });

  const statusMutation = useMutation({
    mutationFn: ({ applicationId, status }: { applicationId: string; status: string }) =>
      recruiterApi.updateApplicationStatus(applicationId, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["job-applicants", activeJobId] });
      toast.success("Pipeline updated");
    },
  });

  const toggleCompare = (id: string) => {
    setCompareIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      return [...current.slice(-2), id];
    });
  };

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-8">
      <div className="mb-6 grid gap-4 xl:grid-cols-[1fr_380px]">
        <GlassCard style={{ padding: "1.6rem", background: "linear-gradient(135deg, rgba(254,1,154,0.12), rgba(255,255,255,0.03) 44%, rgba(34,197,94,0.045))" }}>
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#FE019A]/25 bg-[#FE019A]/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.12em] text-[#FE019A]">
            <ListChecks size={12} />
            Shortlist generator
          </div>
          <h1 className="text-4xl font-light tracking-[-0.04em] text-white">
            Rank candidates, <em className="text-[#FE019A]">then decide</em>
          </h1>
          <p className="mt-2 max-w-2xl text-sm font-light leading-6 text-white/45">
            Generate a practical shortlist from AI scores. Compare up to three applicants side-by-side, inspect concerns, and move strong candidates into screening or interview.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => scoreMutation.mutate()} disabled={!activeJobId || scoreMutation.isPending}>
              <BrainCircuit size={14} />
              {scoreMutation.isPending ? "Generating..." : "Generate shortlist"}
            </button>
            <Link href="/recruiter/candidates" className="btn-ghost">
              <UsersRound size={14} />
              Candidate workspace
            </Link>
          </div>
        </GlassCard>

        <GlassCard style={{ padding: "1.35rem" }}>
          <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
            <Sparkles size={14} className="text-[#FE019A]" />
            Decision set
          </div>
          <HireOSSelect
            value={activeJobId}
            onChange={(nextJobId) => {
              setSelectedJobId(nextJobId);
              setCompareIds([]);
            }}
            options={jobOptions}
            placeholder="Select job"
          />
          <div className="mt-3 rounded-2xl border border-white/[0.06] bg-black/25 p-4">
            <div className="text-xs uppercase tracking-[0.1em] text-white/35">Current role</div>
            <div className="mt-1 text-sm font-light text-white">{activeJob?.title ?? "No job selected"}</div>
          </div>
        </GlassCard>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
        <div className="space-y-3">
          {isLoading ? (
            [1, 2, 3].map((item) => <div key={item} className="h-[130px] rounded-[1.25rem] bg-white/[0.04]" style={{ animation: "pulse 1.5s ease infinite" }} />)
          ) : rankedApplicants.length === 0 ? (
            <GlassCard style={{ padding: "3rem", textAlign: "center" }}>
              <p className="text-sm font-light text-white/40">No applicants found for this job.</p>
            </GlassCard>
          ) : (
            rankedApplicants.map((applicant, index) => {
              const selected = compareIds.includes(applicant.id);
              return (
                <GlassCard key={applicant.id} style={{ padding: "1rem", borderColor: selected ? "rgba(254,1,154,0.42)" : undefined }}>
                  <div className="grid gap-4 lg:grid-cols-[70px_1fr_190px] lg:items-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.07] bg-black/25 text-lg font-light text-white">
                      {index + 1}
                    </div>
                    <div>
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <div className="text-lg font-light text-white">{applicant.candidate?.fullName ?? "Candidate"}</div>
                        {index < 5 && <span className="chip chip-pink"><Star size={9} /> Top {index + 1}</span>}
                      </div>
                      <div className="text-xs text-white/42">{applicant.candidate?.email ?? "Email missing"} - {compareLabel(applicant)}</div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {(applicant.aiScore?.concerns ?? []).slice(0, 4).map((item, i) => <span key={i} className="chip chip-yellow">{String(item)}</span>)}
                        {!(applicant.aiScore?.concerns ?? []).length && <span className="chip chip-green">No major AI concerns</span>}
                      </div>
                    </div>
                    <div>
                      <div className="mb-3 flex items-center justify-between rounded-2xl border border-white/[0.06] bg-black/25 p-3">
                        <span className="text-xs uppercase tracking-[0.1em] text-white/35">Score</span>
                        <span className="text-2xl font-light text-[#FE019A]">{applicant.aiScore?.score ?? "--"}</span>
                      </div>
                      <div className="flex gap-2">
                        <button className="btn-ghost flex-1 px-3 py-2 text-xs" onClick={() => toggleCompare(applicant.id)}>
                          <GitCompare size={12} />
                          {selected ? "Remove" : "Compare"}
                        </button>
                        <button className="btn-ghost px-3 py-2 text-xs" onClick={() => statusMutation.mutate({ applicationId: applicant.id, status: "screening" })}>
                          <CheckCircle2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                </GlassCard>
              );
            })
          )}
        </div>

        <div className="space-y-5">
          <GlassCard className="xl:sticky xl:top-20" style={{ padding: "1.25rem" }}>
            <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
              <Star size={14} className="text-[#FE019A]" />
              Recommended top 5
            </div>
            <div className="space-y-3">
              {topFive.map((applicant, index) => (
                <div key={applicant.id} className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs text-white/35">0{index + 1}</span>
                    <span className="text-lg font-light text-[#FE019A]">{applicant.aiScore?.score ?? "--"}</span>
                  </div>
                  <div className="text-sm font-light text-white">{applicant.candidate?.fullName ?? "Candidate"}</div>
                  <button className="btn-ghost mt-3 w-full px-3 py-2 text-xs" onClick={() => statusMutation.mutate({ applicationId: applicant.id, status: "interview" })}>
                    Move to interview
                    <ChevronRight size={12} />
                  </button>
                </div>
              ))}
              {!topFive.length && <div className="text-sm font-light text-white/35">Score applicants to build the shortlist.</div>}
            </div>
          </GlassCard>

          <GlassCard style={{ padding: "1.25rem" }}>
            <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
              <GitCompare size={14} className="text-[#FE019A]" />
              Compare candidates
            </div>
            <div className="grid gap-3">
              {compared.map((applicant) => (
                <div key={applicant.id} className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="text-sm font-light text-white">{applicant.candidate?.fullName ?? "Candidate"}</div>
                    <span className="text-[#FE019A]">{applicant.aiScore?.score ?? "--"}</span>
                  </div>
                  <div className="text-xs leading-5 text-white/45">
                    {(applicant.aiScore?.matchedRequirements ?? []).slice(0, 4).join(", ") || "No matched requirements yet."}
                  </div>
                </div>
              ))}
              {!compared.length && <div className="rounded-2xl border border-dashed border-white/[0.08] p-5 text-center text-sm font-light text-white/35">Select candidates to compare.</div>}
            </div>
          </GlassCard>
        </div>
      </div>
      <style>{`@keyframes pulse { 0%,100% { opacity: 0.6; } 50% { opacity: 0.3; } }`}</style>
    </div>
  );
}

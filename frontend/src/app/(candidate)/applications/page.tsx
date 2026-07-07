"use client";

import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { candidateApi } from "@/lib/api/candidate";
import type { NormalizedApplication } from "@/lib/api/normalizers";
import { GlassCard } from "@/components/layout/GlassCard";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowUpRight,
  BrainCircuit,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Clock,
  Inbox,
  MapPin,
  Send,
  Sparkles,
  XCircle,
} from "lucide-react";

const statusConfig: Record<string, { label: string; className: string; icon: React.ElementType; helper: string }> = {
  applied: {
    label: "Applied",
    className: "chip-blue",
    icon: Clock,
    helper: "Submitted and waiting for recruiter review.",
  },
  reviewed: {
    label: "Reviewed",
    className: "chip-yellow",
    icon: AlertCircle,
    helper: "Recruiter opened your application.",
  },
  interviewing: {
    label: "Interviewing",
    className: "chip-pink",
    icon: BrainCircuit,
    helper: "Prepare with the interview workspace.",
  },
  offered: {
    label: "Offered",
    className: "chip-green",
    icon: CheckCircle2,
    helper: "Offer stage applications.",
  },
  rejected: {
    label: "Rejected",
    className: "chip-red",
    icon: XCircle,
    helper: "Closed by recruiter.",
  },
  withdrawn: {
    label: "Withdrawn",
    className: "chip-neutral",
    icon: XCircle,
    helper: "Withdrawn by you.",
  },
};

function formatDate(value?: string) {
  if (!value) return "Date unavailable";
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function ApplicationsPage() {
  const qc = useQueryClient();

  const { data: applications = [], isLoading } = useQuery<NormalizedApplication[]>({
    queryKey: ["candidate-applications"],
    queryFn: candidateApi.listApplications,
  });

  const withdrawMutation = useMutation({
    mutationFn: candidateApi.withdrawApplication,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["candidate-applications"] });
      toast.success("Application withdrawn");
    },
    onError: () => toast.error("Failed to withdraw"),
  });

  const grouped = useMemo(() => {
    return Object.keys(statusConfig).reduce<Record<string, NormalizedApplication[]>>((acc, key) => {
      acc[key] = applications.filter((application) => (application.status ?? "applied") === key);
      return acc;
    }, {});
  }, [applications]);

  const totalActive = applications.filter((application) => !["rejected", "withdrawn"].includes(application.status ?? "")).length;
  const interviewing = grouped.interviewing?.length ?? 0;
  const reviewed = grouped.reviewed?.length ?? 0;

  return (
    <div className="mx-auto max-w-[1240px] px-6 py-8">
      <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_420px]">
        <GlassCard
          style={{
            padding: "1.6rem",
            background: "linear-gradient(135deg, rgba(254,1,154,0.12), rgba(255,255,255,0.03) 42%, rgba(34,197,94,0.045))",
          }}
        >
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#FE019A]/25 bg-[#FE019A]/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.12em] text-[#FE019A]">
            <Send size={12} />
            Candidate pipeline
          </div>
          <h1 className="text-4xl font-light tracking-[-0.04em] text-white">
            Applications <em className="text-[#FE019A]">control room</em>
          </h1>
          <p className="mt-2 max-w-2xl text-sm font-light leading-6 text-white/45">
            Track every role you applied to with real job and company data from the backend. Withdraw pending applications and jump back into matching when you need more opportunities.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/jobs" className="btn-primary">
              <BriefcaseBusiness size={14} />
              Browse jobs
            </Link>
            <Link href="/mock-interview" className="btn-ghost">
              <BrainCircuit size={14} />
              Practice interview
            </Link>
          </div>
        </GlassCard>

        <GlassCard style={{ padding: "1.35rem" }}>
          <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
            <Sparkles size={14} className="text-[#FE019A]" />
            Pipeline pulse
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              ["Active", totalActive],
              ["Reviewed", reviewed],
              ["Interviews", interviewing],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
                <div className="text-2xl font-light tracking-[-0.05em] text-white">{value}</div>
                <div className="mt-1 text-[0.65rem] uppercase tracking-[0.1em] text-white/35">{label}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-2xl border border-white/[0.06] bg-black/25 p-4">
            <div className="mb-2 text-xs uppercase tracking-[0.1em] text-white/35">Total applications</div>
            <div className="flex items-end gap-2">
              <span className="text-4xl font-light tracking-[-0.07em] text-white">{applications.length}</span>
              <span className="pb-2 text-sm text-white/35">records</span>
            </div>
          </div>
        </GlassCard>
      </div>

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {[1, 2, 3].map((item) => <div key={item} className="h-[300px] rounded-[1.25rem] bg-white/[0.04]" style={{ animation: "pulse 1.5s ease infinite" }} />)}
        </div>
      ) : applications.length === 0 ? (
        <GlassCard style={{ padding: "4rem", textAlign: "center" }}>
          <Inbox size={42} className="mx-auto mb-4 text-white/20" strokeWidth={1.2} />
          <h2 className="text-2xl font-light text-white">No applications yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm font-light text-white/45">
            Browse open jobs and apply to start building your hiring pipeline.
          </p>
          <Link href="/jobs" className="btn-primary mt-6">
            <BriefcaseBusiness size={14} />
            Browse jobs
          </Link>
        </GlassCard>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {Object.entries(statusConfig).map(([key, { label, className, icon: StatusIcon, helper }]) => (
            <GlassCard key={key} style={{ padding: "1rem" }}>
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusIcon size={13} className="text-white/45" />
                    <span className="text-xs uppercase tracking-[0.1em] text-white/50">{label}</span>
                  </div>
                  <p className="mt-1 text-xs font-light leading-5 text-white/32">{helper}</p>
                </div>
                <span className="chip chip-neutral">{grouped[key].length}</span>
              </div>

              <div className="flex flex-col gap-3">
                {grouped[key].length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/[0.07] bg-black/20 p-6 text-center text-xs font-light text-white/25">
                    Empty
                  </div>
                ) : (
                  grouped[key].map((application) => {
                    const job = application.job;
                    const title = application.jobTitle ?? job?.title ?? "Role not linked";
                    const company = application.companyName ?? job?.companyName ?? "Company not linked";

                    return (
                      <div key={application.id} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
                        <div className="mb-3 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-light leading-5 text-white">{title}</div>
                            <div className="mt-1 flex items-center gap-1 text-xs text-[#FE019A]">
                              <Building2 size={11} />
                              {company}
                            </div>
                          </div>
                          <span className={`chip ${className}`}>
                            <StatusIcon size={8} />
                            {label}
                          </span>
                        </div>

                        <div className="mb-3 flex flex-wrap gap-2 text-xs text-white/38">
                          {job?.location && <span className="inline-flex items-center gap-1"><MapPin size={11} />{job.location}</span>}
                          {job?.remoteType && <span className="chip chip-neutral">{job.remoteType}</span>}
                          {job?.seniority && <span className="chip chip-neutral">{job.seniority}</span>}
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                          <span className="text-[0.68rem] uppercase tracking-[0.08em] text-white/30">{formatDate(application.createdAt)}</span>
                          <div className="flex gap-2">
                            {application.jobId && (
                              <Link href={`/jobs?view=${application.jobId}`} className="btn-ghost px-3 py-2 text-xs">
                                <ArrowUpRight size={12} />
                              </Link>
                            )}
                            {key === "applied" && (
                              <button
                                className="btn-ghost px-3 py-2 text-xs text-red-300"
                                style={{ borderColor: "rgba(248,113,113,0.24)" }}
                                onClick={() => {
                                  if (confirm("Withdraw this application?")) withdrawMutation.mutate(application.id);
                                }}
                              >
                                Withdraw
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </GlassCard>
          ))}
        </div>
      )}
      <style>{`@keyframes pulse { 0%,100% { opacity: 0.6; } 50% { opacity: 0.3; } }`}</style>
    </div>
  );
}

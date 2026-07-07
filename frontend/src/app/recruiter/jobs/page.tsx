"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { recruiterApi } from "@/lib/api/recruiter";
import { GlassCard } from "@/components/layout/GlassCard";
import { toast } from "sonner";
import Link from "next/link";
import {
  Plus, Pencil, Trash2, Play, Pause, X,
  Users, ChevronRight, Clock, CheckCircle2, XCircle, PauseCircle
} from "lucide-react";

const statusConfig: Record<string, { label: string; className: string; icon: React.ElementType }> = {
  draft:  { label: "Draft",  className: "chip-neutral", icon: Clock },
  open:   { label: "Open",   className: "chip-green",   icon: CheckCircle2 },
  paused: { label: "Paused", className: "chip-yellow",  icon: PauseCircle },
  closed: { label: "Closed", className: "chip-red",     icon: XCircle },
};

interface Job {
  id: string;
  title: string;
  status?: string;
  applicantCount?: number;
  createdAt?: string;
  location?: string;
  remoteType?: string;
  seniority?: string;
  employmentType?: string;
}

export default function RecruiterJobsPage() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["recruiter-jobs", statusFilter],
    queryFn: () => recruiterApi.listJobs({ status: statusFilter || undefined, limit: 50 }),
  });
  const jobs: Job[] = data?.data ?? [];

  const publishMutation = useMutation({
    mutationFn: recruiterApi.publishJob,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["recruiter-jobs"] }); toast.success("Job published!"); },
  });
  const pauseMutation = useMutation({
    mutationFn: recruiterApi.pauseJob,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["recruiter-jobs"] }); toast.success("Job paused"); },
  });
  const closeMutation = useMutation({
    mutationFn: recruiterApi.closeJob,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["recruiter-jobs"] }); toast.success("Job closed"); },
  });
  const deleteMutation = useMutation({
    mutationFn: recruiterApi.deleteJob,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["recruiter-jobs"] }); toast.success("Job deleted"); },
  });

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "2rem 1.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "1.75rem" }}>
        <div>
          <h1 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.8rem", letterSpacing: "-0.03em", color: "#f0f0f0" }}>Jobs</h1>
          <p style={{ fontSize: "0.82rem", color: "rgba(240,240,240,0.4)", fontWeight: 300 }}>{jobs.length} jobs</p>
        </div>
        <Link href="/recruiter/jobs/new" className="btn-primary" style={{ fontSize: "0.82rem" }}>
          <Plus size={14} /> Post a Job
        </Link>
      </div>

      {/* Status filter */}
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem", flexWrap: "wrap" }}>
        {["", "draft", "open", "paused", "closed"].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            style={{
              padding: "0.4rem 0.875rem",
              borderRadius: "999px",
              border: `1px solid ${statusFilter === s ? "rgba(254,1,154,0.5)" : "rgba(255,255,255,0.1)"}`,
              background: statusFilter === s ? "rgba(254,1,154,0.12)" : "transparent",
              color: statusFilter === s ? "#FE019A" : "rgba(240,240,240,0.6)",
              fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif",
              fontWeight: 300,
              fontSize: "0.78rem",
              cursor: "pointer",
              transition: "all 0.2s",
              textTransform: "capitalize",
            }}
          >
            {s || "All"}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {[1, 2, 3].map((n) => <div key={n} style={{ height: 90, borderRadius: "1.25rem", background: "rgba(255,255,255,0.04)", animation: "pulse 1.5s ease infinite" }} />)}
        </div>
      ) : jobs.length === 0 ? (
        <GlassCard style={{ padding: "4rem", textAlign: "center" }}>
          <p style={{ fontSize: "0.9rem", color: "rgba(240,240,240,0.4)", fontWeight: 300, marginBottom: "1.5rem" }}>No jobs found</p>
          <Link href="/recruiter/jobs/new" className="btn-primary" style={{ display: "inline-flex" }}>
            <Plus size={13} /> Post first job
          </Link>
        </GlassCard>
      ) : (
        <GlassCard style={{ padding: 0, overflow: "hidden" }}>
          {jobs.map((job, i) => {
            const st = statusConfig[job.status ?? "draft"] ?? statusConfig.draft;
            const StatusIcon = st.icon;
            return (
              <div key={job.id} style={{ display: "flex", alignItems: "center", padding: "1rem 1.5rem", borderBottom: i < jobs.length - 1 ? "1px solid rgba(255,255,255,0.05)" : "none", gap: "1rem" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "0.88rem", color: "#f0f0f0", fontWeight: 300, marginBottom: "0.25rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{job.title}</div>
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                    {job.location && <span style={{ fontSize: "0.7rem", color: "rgba(240,240,240,0.4)" }}>{job.location}</span>}
                    {job.remoteType && <span className="chip chip-neutral" style={{ fontSize: "0.62rem" }}>{job.remoteType}</span>}
                    {job.seniority && <span className="chip chip-neutral" style={{ fontSize: "0.62rem" }}>{job.seniority}</span>}
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexShrink: 0 }}>
                  <span className={`chip ${st.className}`} style={{ fontSize: "0.62rem" }}>
                    <StatusIcon size={8} />{st.label}
                  </span>
                  <Link href={`/recruiter/jobs/${job.id}/applicants`} style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontSize: "0.72rem", color: "rgba(240,240,240,0.5)", textDecoration: "none" }}>
                    <Users size={12} />{job.applicantCount ?? 0}
                  </Link>

                  {/* Actions */}
                  {job.status === "draft" && (
                    <button className="btn-ghost" style={{ padding: "0.35rem 0.75rem", fontSize: "0.72rem" }} onClick={() => publishMutation.mutate(job.id)}>
                      <Play size={11} />Publish
                    </button>
                  )}
                  {job.status === "open" && (
                    <button className="btn-ghost" style={{ padding: "0.35rem 0.75rem", fontSize: "0.72rem" }} onClick={() => pauseMutation.mutate(job.id)}>
                      <Pause size={11} />Pause
                    </button>
                  )}
                  {(job.status === "open" || job.status === "paused") && (
                    <button className="btn-ghost" style={{ padding: "0.35rem 0.75rem", fontSize: "0.72rem", color: "rgba(239,68,68,0.7)", borderColor: "rgba(239,68,68,0.2)" }} onClick={() => closeMutation.mutate(job.id)}>
                      <X size={11} />Close
                    </button>
                  )}
                  <Link href={`/recruiter/jobs/${job.id}`} className="btn-ghost" style={{ padding: "0.35rem" }}>
                    <Pencil size={12} />
                  </Link>
                  <button className="btn-ghost" style={{ padding: "0.35rem", color: "rgba(239,68,68,0.7)", borderColor: "rgba(239,68,68,0.2)" }}
                    onClick={() => { if (confirm("Delete this job?")) deleteMutation.mutate(job.id); }}>
                    <Trash2 size={12} />
                  </button>
                  <Link href={`/recruiter/jobs/${job.id}/applicants`} className="btn-ghost" style={{ padding: "0.35rem" }}>
                    <ChevronRight size={13} />
                  </Link>
                </div>
              </div>
            );
          })}
        </GlassCard>
      )}
      <style>{`@keyframes pulse { 0%,100% { opacity: 0.6; } 50% { opacity: 0.3; } }`}</style>
    </div>
  );
}

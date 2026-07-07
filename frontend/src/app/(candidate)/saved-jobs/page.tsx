"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { candidateApi } from "@/lib/api/candidate";
import { GlassCard } from "@/components/layout/GlassCard";
import { toast } from "sonner";
import { Bookmark, MapPin, Trash2, ExternalLink, Inbox } from "lucide-react";
import Link from "next/link";

interface SavedJob {
  id: string;
  jobId?: string;
  job?: { id?: string; title?: string; companyName?: string; location?: string; remoteType?: string; seniority?: string; salaryMin?: number; salaryMax?: number; };
  createdAt?: string;
}

export default function SavedJobsPage() {
  const qc = useQueryClient();
  const { data: savedJobs = [], isLoading } = useQuery<SavedJob[]>({ queryKey: ["candidate-saved-jobs"], queryFn: candidateApi.listSavedJobs });

  const unsaveMutation = useMutation({
    mutationFn: (jobId: string) => candidateApi.unsaveJob(jobId),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["candidate-saved-jobs"] }); toast.success("Job removed from saved"); },
  });

  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "2rem 1.5rem" }}>
      <div style={{ marginBottom: "2rem", display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <h1 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.8rem", letterSpacing: "-0.03em", color: "#f0f0f0" }}>Saved Jobs</h1>
          <p style={{ fontSize: "0.82rem", color: "rgba(240,240,240,0.4)", fontWeight: 300 }}>{(savedJobs as SavedJob[]).length} jobs saved</p>
        </div>
        <Link href="/jobs" className="btn-ghost" style={{ fontSize: "0.8rem" }}>Browse more jobs</Link>
      </div>

      {isLoading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {[1, 2, 3].map((n) => <div key={n} style={{ height: 90, borderRadius: "1.25rem", background: "rgba(255,255,255,0.04)", animation: "pulse 1.5s ease infinite" }} />)}
        </div>
      ) : (savedJobs as SavedJob[]).length === 0 ? (
        <GlassCard style={{ padding: "4rem", textAlign: "center" }}>
          <Inbox size={36} color="rgba(240,240,240,0.2)" strokeWidth={1} style={{ marginBottom: "1rem" }} />
          <p style={{ fontSize: "0.9rem", color: "rgba(240,240,240,0.4)", fontWeight: 300, marginBottom: "1rem" }}>No saved jobs yet</p>
          <Link href="/jobs" className="btn-primary" style={{ display: "inline-flex" }}>
            <Bookmark size={13} /> Browse Jobs
          </Link>
        </GlassCard>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {(savedJobs as SavedJob[]).map((saved) => {
            const job = saved.job;
            const jobId = job?.id ?? saved.jobId ?? saved.id;
            return (
              <GlassCard key={saved.id} hover style={{ padding: "1.25rem 1.5rem" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: "0.9rem", color: "#f0f0f0", fontWeight: 300, marginBottom: "0.2rem" }}>{job?.title ?? "Job Role"}</div>
                    <div style={{ fontSize: "0.75rem", color: "rgba(240,240,240,0.5)", marginBottom: "0.625rem" }}>{job?.companyName ?? "Company"}</div>
                    <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                      {job?.location && <span style={{ display: "flex", alignItems: "center", gap: "0.2rem", fontSize: "0.7rem", color: "rgba(240,240,240,0.4)" }}><MapPin size={10} />{job.location}</span>}
                      {job?.remoteType && <span className="chip chip-neutral" style={{ fontSize: "0.62rem" }}>{job.remoteType}</span>}
                      {job?.seniority && <span className="chip chip-neutral" style={{ fontSize: "0.62rem" }}>{job.seniority}</span>}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    <Link href={`/jobs?view=${jobId}`} className="btn-ghost" style={{ padding: "0.4rem", fontSize: "0.75rem" }}>
                      <ExternalLink size={13} />
                    </Link>
                    <button className="btn-ghost" style={{ padding: "0.4rem", color: "rgba(239,68,68,0.7)", borderColor: "rgba(239,68,68,0.2)" }}
                      onClick={() => unsaveMutation.mutate(jobId)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}
      <style>{`@keyframes pulse { 0%,100% { opacity: 0.6; } 50% { opacity: 0.3; } }`}</style>
    </div>
  );
}

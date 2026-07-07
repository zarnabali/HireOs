"use client";

import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { recruiterApi } from "@/lib/api/recruiter";
import { useAuthStore } from "@/lib/stores/authStore";
import { GlassCard } from "@/components/layout/GlassCard";
import Link from "next/link";
import { Briefcase, Users, ChevronRight, Plus, BarChart3, Clock, CheckCircle2, XCircle, PauseCircle } from "lucide-react";

const jobStatusConfig: Record<string, { label: string; className: string; icon: React.ElementType }> = {
  draft:   { label: "Draft",   className: "chip-neutral", icon: Clock },
  open:    { label: "Open",    className: "chip-green",   icon: CheckCircle2 },
  paused:  { label: "Paused",  className: "chip-yellow",  icon: PauseCircle },
  closed:  { label: "Closed",  className: "chip-red",     icon: XCircle },
};

interface Job {
  id: string;
  title: string;
  status?: string;
  applicantCount?: number;
  createdAt?: string;
  location?: string;
  remoteType?: string;
}

export default function RecruiterDashboard() {
  const { user } = useAuthStore();
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: jobsData } = useQuery({
    queryKey: ["recruiter-jobs"],
    queryFn: () => recruiterApi.listJobs({ limit: 20 }),
  });

  const jobs: Job[] = jobsData?.data ?? [];
  const totalApplicants = jobs.reduce((s, j) => s + (j.applicantCount ?? 0), 0);
  const openJobs = jobs.filter((j) => j.status === "open").length;
  const draftJobs = jobs.filter((j) => j.status === "draft").length;

  // Removed GSAP animations to prevent UI freezing and stuck opacity

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  };

  const stats = [
    { label: "Active Jobs",       value: openJobs,        icon: Briefcase,  color: "#FE019A",  href: "/recruiter/jobs" },
    { label: "Total Applicants",  value: totalApplicants, icon: Users,      color: "#a855f7",  href: "/recruiter/jobs" },
    { label: "Draft Jobs",        value: draftJobs,       icon: Clock,      color: "#fbbf24",  href: "/recruiter/jobs" },
    { label: "Total Jobs",        value: jobs.length,     icon: BarChart3,  color: "#06b6d4",  href: "/recruiter/jobs" },
  ];

  return (
    <div ref={containerRef} style={{ maxWidth: 1200, margin: "0 auto", padding: "2rem 1.5rem" }}>
      {/* Header */}
      <div style={{ marginBottom: "2rem", display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <p style={{ fontSize: "0.72rem", color: "rgba(240,240,240,0.4)", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "0.25rem" }}>{greeting()},</p>
          <h1 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "2rem", letterSpacing: "-0.03em", color: "#f0f0f0" }}>
            {user?.fullName?.split(" ")[0] ?? "Recruiter"} <em style={{ color: "#FE019A" }}>—</em>
          </h1>
          <p style={{ fontSize: "0.82rem", color: "rgba(240,240,240,0.4)", fontWeight: 300 }}>Your hiring overview</p>
        </div>
        <Link href="/recruiter/jobs/new" className="btn-primary" style={{ fontSize: "0.82rem" }}>
          <Plus size={14} /> Post a Job
        </Link>
      </div>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
        {stats.map(({ label, value, icon: Icon, color, href }) => (
          <Link key={label} href={href} style={{ textDecoration: "none" }}>
            <GlassCard hover className="stat-card" style={{ padding: "1.5rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div className="metric-value" style={{ color }}>{value}</div>
                  <div className="metric-label" style={{ marginTop: "0.25rem" }}>{label}</div>
                </div>
                <div style={{ width: 34, height: 34, borderRadius: "0.625rem", background: `${color}18`, border: `1px solid ${color}30`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Icon size={14} color={color} strokeWidth={1.5} />
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.25rem", marginTop: "1rem" }}>
                <span style={{ fontSize: "0.7rem", color: "rgba(240,240,240,0.35)" }}>View</span>
                <ChevronRight size={10} color="rgba(240,240,240,0.35)" />
              </div>
            </GlassCard>
          </Link>
        ))}
      </div>

      {/* Job pipeline */}
      <GlassCard style={{ padding: "1.5rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
          <h2 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "0.95rem", color: "#f0f0f0" }}>Job Pipeline</h2>
          <Link href="/recruiter/jobs" style={{ fontSize: "0.72rem", color: "#FE019A", textDecoration: "none" }}>Manage all</Link>
        </div>

        {jobs.length === 0 ? (
          <div style={{ textAlign: "center", padding: "3rem" }}>
            <p style={{ fontSize: "0.85rem", color: "rgba(240,240,240,0.35)", marginBottom: "1rem" }}>No jobs yet</p>
            <Link href="/recruiter/jobs/new" className="btn-primary" style={{ display: "inline-flex" }}>
              <Plus size={13} /> Post your first job
            </Link>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0" }}>
            {jobs.slice(0, 8).map((job, i) => {
              const st = jobStatusConfig[job.status ?? "draft"] ?? jobStatusConfig.draft;
              const StatusIcon = st.icon;
              return (
                <div key={job.id} className="job-row" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.875rem 0", borderBottom: i < jobs.length - 1 ? "1px solid rgba(255,255,255,0.05)" : "none" }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: "0.85rem", color: "#f0f0f0", fontWeight: 300, marginBottom: "0.125rem" }}>{job.title}</div>
                    <div style={{ fontSize: "0.7rem", color: "rgba(240,240,240,0.4)" }}>
                      {job.applicantCount ?? 0} applicants · {job.createdAt ? new Date(job.createdAt).toLocaleDateString() : "Recent"}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    <span className={`chip ${st.className}`} style={{ fontSize: "0.62rem" }}>
                      <StatusIcon size={8} />{st.label}
                    </span>
                    <Link href={`/recruiter/jobs/${job.id}/applicants`} className="btn-ghost" style={{ padding: "0.35rem 0.75rem", fontSize: "0.72rem" }}>
                      Applicants <ChevronRight size={11} />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>

      {/* Quick actions */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1rem", marginTop: "1.25rem" }}>
        {[
          { href: "/recruiter/jobs/new", label: "Post a New Job", desc: "Create and publish a job listing" },
          { href: "/recruiter/candidates", label: "Candidate Intelligence", desc: "Score applicants and inspect evidence" },
          { href: "/recruiter/shortlist", label: "Generate Shortlist", desc: "Rank, compare, and move candidates forward" },
          { href: "/recruiter/interviews", label: "Interview Kits", desc: "Create tailored questions from job and resume data" },
          { href: "/recruiter/ai-recruiter", label: "AI Recruiter Chat", desc: "Ask about candidates or search talent" },
          { href: "/recruiter/company", label: "Company Profile", desc: "Update your company information" },
        ].map(({ href, label, desc }) => (
          <Link key={href} href={href} style={{ textDecoration: "none" }}>
            <GlassCard hover style={{ padding: "1.25rem 1.5rem" }}>
              <div style={{ fontSize: "0.85rem", color: "#f0f0f0", fontWeight: 300, marginBottom: "0.25rem" }}>{label}</div>
              <div style={{ fontSize: "0.72rem", color: "rgba(240,240,240,0.4)", lineHeight: 1.5 }}>{desc}</div>
              <ChevronRight size={13} color="#FE019A" style={{ marginTop: "0.875rem" }} />
            </GlassCard>
          </Link>
        ))}
      </div>
    </div>
  );
}

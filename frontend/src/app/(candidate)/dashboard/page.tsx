"use client";

import { useRef } from "react";
import { useAuthStore } from "@/lib/stores/authStore";
import { GlassCard } from "@/components/layout/GlassCard";
import { candidateApi } from "@/lib/api/candidate";
import { jobsApi } from "@/lib/api/recruiter";
import {
  Send, Bookmark, FileText, BrainCircuit,
  TrendingUp, ChevronRight, Clock, CheckCircle2,
  XCircle, AlertCircle, MapPin, Sparkles, Layers3
} from "lucide-react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { experienceCompany, experienceTitle } from "@/lib/resumeStructured";

type ExtractedExperience = {
  title?: string;
  company?: string;
};

type ExtractedEducation = {
  institution?: string;
  degree?: string;
  field?: string;
};

type ExtractedContact = {
  full_name?: string;
  email?: string;
  location?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
};

const statusConfig: Record<string, { label: string; className: string; icon: React.ElementType }> = {
  applied:       { label: "Applied",      className: "chip-blue",    icon: Clock },
  reviewed:      { label: "Reviewed",     className: "chip-yellow",  icon: AlertCircle },
  interviewing:  { label: "Interviewing", className: "chip-pink",    icon: BrainCircuit },
  offered:       { label: "Offered",      className: "chip-green",   icon: CheckCircle2 },
  rejected:      { label: "Rejected",     className: "chip-red",     icon: XCircle },
  withdrawn:     { label: "Withdrawn",    className: "chip-neutral", icon: XCircle },
};

export default function CandidateDashboard() {
  const { user } = useAuthStore();
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: applications = [] } = useQuery({
    queryKey: ["candidate-applications"],
    queryFn: candidateApi.listApplications,
  });

  const { data: savedJobs = [] } = useQuery({
    queryKey: ["candidate-saved-jobs"],
    queryFn: candidateApi.listSavedJobs,
  });

  const { data: resumes = [] } = useQuery({
    queryKey: ["candidate-resumes"],
    queryFn: candidateApi.listResumes,
  });

  const { data: jobsData } = useQuery({
    queryKey: ["public-jobs"],
    queryFn: () => jobsApi.listOpenJobs({ limit: 5 }),
  });

  const recentApps = (applications as Record<string, unknown>[]).slice(0, 5);
  const primaryResume = (resumes as Record<string, unknown>[]).find((r) => r.is_primary) ?? (resumes as Record<string, unknown>[])[0];
  const resumeScore = ((primaryResume?.resume_scores as Record<string, unknown>[])?.[0]?.score as number) ?? null;

  // Removed GSAP animations to prevent UI freezing and stuck opacity

  const stats = [
    { label: "Applications", value: (applications as unknown[]).length, icon: Send, href: "/applications", color: "#FE019A" },
    { label: "Saved Jobs",   value: (savedJobs as unknown[]).length,   icon: Bookmark, href: "/saved-jobs",   color: "#a855f7" },
    { label: "Resumes",      value: (resumes as unknown[]).length,      icon: FileText, href: "/resumes",      color: "#06b6d4" },
    { label: "Resume Score", value: resumeScore !== null ? `${resumeScore}` : "—", icon: TrendingUp, href: "/resumes", color: "#22c55e" },
  ];

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  };

  const structuredData = (primaryResume?.structured_data as Record<string, unknown>) ?? {};
  const extractedContact = (structuredData.contact as ExtractedContact | undefined) ?? {};
  const extractedSkills = Array.isArray(structuredData.skills) ? structuredData.skills.slice(0, 8) : [];
  const extractedSummary = structuredData.summary as string | undefined;
  const extractedExperience = Array.isArray(structuredData.experience) ? structuredData.experience.slice(0, 2) : [];
  const extractedEducation = Array.isArray(structuredData.education) ? structuredData.education.slice(0, 2) : [];
  const totalSkills = Array.isArray(structuredData.skills) ? structuredData.skills.length : 0;
  const totalExperience = Array.isArray(structuredData.experience) ? structuredData.experience.length : 0;
  const totalEducation = Array.isArray(structuredData.education) ? structuredData.education.length : 0;
  const signalScore = Math.min(100, (totalSkills ? 30 : 0) + (totalExperience ? 30 : 0) + (totalEducation ? 20 : 0) + (extractedSummary ? 20 : 0));
  const displayName = extractedContact.full_name ?? user?.fullName ?? "Candidate";
  const primaryResumeTitle = (primaryResume?.title as string | undefined) ?? "No primary resume";

  return (
    <div ref={containerRef} style={{ maxWidth: 1200, margin: "0 auto", padding: "2rem 1.5rem" }}>
      {/* Header */}
      <div style={{ marginBottom: "2rem" }}>
        <p style={{ fontSize: "0.72rem", color: "rgba(240,240,240,0.4)", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "0.25rem" }}>
          {greeting()},
        </p>
        <h1 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "2rem", letterSpacing: "-0.03em", color: "#f0f0f0" }}>
          {user?.fullName?.split(" ")[0] ?? "there"} <em style={{ color: "#FE019A" }}>—</em>
        </h1>
        <p style={{ fontSize: "0.82rem", color: "rgba(240,240,240,0.4)", fontWeight: 300 }}>
          Here&apos;s your career overview
        </p>
      </div>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
        {stats.map(({ label, value, icon: Icon, href, color }) => (
          <Link key={label} href={href} style={{ textDecoration: "none" }}>
            <GlassCard hover className="stat-card" style={{ padding: "1.5rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div className="metric-value" style={{ color, letterSpacing: "-0.04em" }}>{value}</div>
                  <div className="metric-label" style={{ marginTop: "0.25rem" }}>{label}</div>
                </div>
                <div style={{ width: 34, height: 34, borderRadius: "0.625rem", background: `${color}18`, border: `1px solid ${color}30`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Icon size={14} color={color} strokeWidth={1.5} />
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.25rem", marginTop: "1rem" }}>
                <span style={{ fontSize: "0.7rem", color: "rgba(240,240,240,0.35)" }}>View all</span>
                <ChevronRight size={10} color="rgba(240,240,240,0.35)" />
              </div>
            </GlassCard>
          </Link>
        ))}
      </div>

      {/* Profile Signal */}
      <GlassCard
        className="section-card"
        style={{
          padding: "1.25rem",
          marginBottom: "1.25rem",
          overflow: "hidden",
          position: "relative",
          background: "linear-gradient(135deg, rgba(254,1,154,0.10), rgba(255,255,255,0.035) 36%, rgba(6,182,212,0.045))",
        }}
      >
        <div style={{ position: "absolute", inset: 0, backgroundImage: "linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px)", backgroundSize: "38px 38px", opacity: 0.35, pointerEvents: "none" }} />
        <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1rem" }}>
          <div style={{ border: "1px solid rgba(255,255,255,0.07)", borderRadius: "1.15rem", background: "rgba(0,0,0,0.24)", padding: "1.25rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "flex-start", marginBottom: "1rem" }}>
              <div>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", padding: "0.25rem 0.65rem", borderRadius: "999px", background: "rgba(254,1,154,0.13)", border: "1px solid rgba(254,1,154,0.22)", color: "#FE019A", fontSize: "0.64rem", letterSpacing: "0.1em", textTransform: "uppercase" }}>
                  <Sparkles size={11} />
                  Profile signal
                </div>
                <h2 style={{ marginTop: "0.85rem", fontSize: "1.75rem", lineHeight: 1.05, fontWeight: 300, color: "#fff", letterSpacing: "-0.045em" }}>
                  {displayName}
                </h2>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.65rem", color: "rgba(240,240,240,0.5)", fontSize: "0.74rem" }}>
                  {extractedContact.location && <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}><MapPin size={11} />{extractedContact.location}</span>}
                  <span>{primaryResumeTitle}</span>
                </div>
              </div>
              <Link href="/resumes" className="btn-ghost" style={{ padding: "0.45rem 0.9rem", fontSize: "0.72rem", whiteSpace: "nowrap" }}>
                Tune resume
                <ChevronRight size={12} />
              </Link>
            </div>

            {Object.keys(structuredData).length > 0 ? (
              <>
                <p style={{ maxWidth: 680, minHeight: 58, fontSize: "0.88rem", lineHeight: 1.65, color: "rgba(240,240,240,0.68)", fontWeight: 300 }}>
                  {extractedSummary ?? "Your primary resume is parsed. Add a concise summary to make your profile signal sharper for job matching."}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginTop: "1rem" }}>
                  {(extractedSkills as Array<string | { name?: string }>).map((skill, idx) => (
                    <span key={idx} className="chip chip-pink" style={{ fontSize: "0.66rem" }}>
                      {typeof skill === "string" ? skill : skill.name || "Skill"}
                    </span>
                  ))}
                  {totalSkills > extractedSkills.length && <span className="chip chip-neutral" style={{ fontSize: "0.66rem" }}>+{totalSkills - extractedSkills.length} more</span>}
                </div>
              </>
            ) : (
              <div style={{ border: "1px solid rgba(251,191,36,0.18)", background: "rgba(251,191,36,0.055)", borderRadius: "1rem", padding: "1rem", color: "rgba(240,240,240,0.58)", fontSize: "0.84rem" }}>
                Upload and extract a resume to build your profile signal, job matching context, and resume score.
              </div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateRows: "auto 1fr", gap: "1rem" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0.75rem" }}>
              <div style={{ border: "1px solid rgba(254,1,154,0.18)", borderRadius: "1rem", background: "rgba(0,0,0,0.28)", padding: "1rem" }}>
                <div style={{ fontSize: "0.66rem", color: "rgba(240,240,240,0.38)", letterSpacing: "0.1em", textTransform: "uppercase" }}>Signal</div>
                <div style={{ marginTop: "0.45rem", display: "flex", alignItems: "end", gap: "0.25rem" }}>
                  <span style={{ fontSize: "2.2rem", lineHeight: 1, color: "#fff", letterSpacing: "-0.07em" }}>{signalScore}</span>
                  <span style={{ fontSize: "0.8rem", color: "rgba(240,240,240,0.35)", paddingBottom: 4 }}>/100</span>
                </div>
                <div style={{ height: 4, borderRadius: 999, background: "rgba(255,255,255,0.08)", marginTop: "0.85rem", overflow: "hidden" }}>
                  <div style={{ width: `${signalScore}%`, height: "100%", background: "linear-gradient(90deg, #FE019A, #7dd3fc)", borderRadius: 999 }} />
                </div>
              </div>
              <div style={{ border: "1px solid rgba(255,255,255,0.07)", borderRadius: "1rem", background: "rgba(0,0,0,0.22)", padding: "1rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", color: "rgba(240,240,240,0.42)", fontSize: "0.66rem", textTransform: "uppercase", letterSpacing: "0.1em" }}>
                  <Layers3 size={12} />
                  Parsed assets
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.55rem", marginTop: "0.8rem" }}>
                  {[
                    ["Skills", totalSkills],
                    ["Roles", totalExperience],
                    ["Edu", totalEducation],
                  ].map(([label, value]) => (
                    <div key={label} style={{ borderRadius: "0.75rem", background: "rgba(255,255,255,0.035)", padding: "0.65rem 0.55rem" }}>
                      <div style={{ color: "#fff", fontSize: "1rem", lineHeight: 1 }}>{value}</div>
                      <div style={{ color: "rgba(240,240,240,0.35)", fontSize: "0.62rem", marginTop: "0.25rem" }}>{label}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "0.75rem" }}>
              <div style={{ border: "1px solid rgba(255,255,255,0.07)", borderRadius: "1rem", background: "rgba(0,0,0,0.22)", padding: "1rem" }}>
                <div style={{ fontSize: "0.66rem", color: "rgba(240,240,240,0.38)", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "0.75rem" }}>Experience</div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                  {(extractedExperience as ExtractedExperience[]).map((item, idx) => (
                    <div key={idx}>
                      <div style={{ fontSize: "0.78rem", color: "#fff", lineHeight: 1.25 }}>{experienceTitle(item as Record<string, unknown>)}</div>
                      <div style={{ fontSize: "0.66rem", color: "#FE019A", marginTop: "0.15rem" }}>{experienceCompany(item as Record<string, unknown>)}</div>
                    </div>
                  ))}
                  {!extractedExperience.length && <div style={{ color: "rgba(240,240,240,0.35)", fontSize: "0.76rem" }}>No role history extracted yet.</div>}
                </div>
              </div>
              <div style={{ border: "1px solid rgba(255,255,255,0.07)", borderRadius: "1rem", background: "rgba(0,0,0,0.22)", padding: "1rem" }}>
                <div style={{ fontSize: "0.66rem", color: "rgba(240,240,240,0.38)", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "0.75rem" }}>Education</div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                  {(extractedEducation as ExtractedEducation[]).map((item, idx) => (
                    <div key={idx}>
                      <div style={{ fontSize: "0.78rem", color: "#fff", lineHeight: 1.25 }}>{item.institution ?? "Institution"}</div>
                      <div style={{ fontSize: "0.66rem", color: "rgba(240,240,240,0.42)", marginTop: "0.15rem" }}>{[item.degree, item.field].filter(Boolean).join(" - ")}</div>
                    </div>
                  ))}
                  {!extractedEducation.length && <div style={{ color: "rgba(240,240,240,0.35)", fontSize: "0.76rem" }}>No education extracted yet.</div>}
                </div>
              </div>
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Main grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
        {/* Recent Applications */}
        <GlassCard className="section-card" style={{ padding: "1.5rem", gridColumn: "1 / 2" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
            <h2 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "0.95rem", color: "#f0f0f0", letterSpacing: "-0.01em" }}>Recent Applications</h2>
            <Link href="/applications" style={{ fontSize: "0.72rem", color: "#FE019A", textDecoration: "none", letterSpacing: "0.04em" }}>View all</Link>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {recentApps.length === 0 ? (
              <div style={{ textAlign: "center", padding: "2rem", color: "rgba(240,240,240,0.3)", fontSize: "0.82rem" }}>
                No applications yet.{" "}
                <Link href="/jobs" style={{ color: "#FE019A" }}>Browse jobs</Link>
              </div>
            ) : (
              recentApps.map((app) => {
                const st = statusConfig[(app.status as string) ?? "applied"] ?? statusConfig.applied;
                const StatusIcon = st.icon;
                return (
                  <div key={app.id as string} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.75rem 1rem", background: "rgba(255,255,255,0.02)", borderRadius: "0.75rem", border: "1px solid rgba(255,255,255,0.05)" }}>
                    <div>
                      <div style={{ fontSize: "0.82rem", color: "#f0f0f0", fontWeight: 300 }}>{(app.jobTitle as string) ?? "Role"}</div>
                      <div style={{ fontSize: "0.7rem", color: "rgba(240,240,240,0.4)", marginTop: "0.125rem" }}>{(app.companyName as string) ?? "Company"}</div>
                    </div>
                    <span className={`chip ${st.className}`}>
                      <StatusIcon size={9} />
                      {st.label}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </GlassCard>

        {/* Right column */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          {/* Resume health */}
          <GlassCard className="section-card" style={{ padding: "1.5rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h2 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "0.95rem", color: "#f0f0f0" }}>Resume Health</h2>
              <Link href="/resumes" style={{ fontSize: "0.72rem", color: "#FE019A", textDecoration: "none" }}>Manage</Link>
            </div>
            {primaryResume ? (
              <div style={{ display: "flex", alignItems: "center", gap: "1.25rem" }}>
                {/* Score ring */}
                <svg width={72} height={72} viewBox="0 0 72 72">
                  <circle cx={36} cy={36} r={30} fill="none" strokeWidth={4} className="score-ring-track" />
                  <circle
                    cx={36} cy={36} r={30}
                    fill="none" strokeWidth={4}
                    className="score-ring-fill"
                    strokeDasharray={`${2 * Math.PI * 30}`}
                    strokeDashoffset={`${2 * Math.PI * 30 * (1 - ((resumeScore as number) ?? 0) / 100)}`}
                    transform="rotate(-90 36 36)"
                  />
                  <text x={36} y={40} textAnchor="middle" fill="#f0f0f0" fontSize={14} fontFamily="Helvetica Neue, Arial" fontWeight={300}>
                    {resumeScore !== null && resumeScore !== undefined ? String(resumeScore) : "—"}
                  </text>
                </svg>
                <div>
                  <div style={{ fontSize: "0.82rem", color: "#f0f0f0", marginBottom: "0.25rem" }}>{primaryResume.title as string ?? "Primary Resume"}</div>
                  <div style={{ fontSize: "0.72rem", color: "rgba(240,240,240,0.4)" }}>
                    {resumeScore ? `${resumeScore}/100 resume score` : "Score not yet generated"}
                  </div>
                  <Link href="/resumes" className="btn-primary" style={{ display: "inline-flex", marginTop: "0.75rem", padding: "0.35rem 0.875rem", fontSize: "0.72rem" }}>
                    Analyze resume
                  </Link>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: "center", padding: "1.5rem" }}>
                <p style={{ fontSize: "0.82rem", color: "rgba(240,240,240,0.4)", marginBottom: "1rem" }}>No resume uploaded yet</p>
                <Link href="/resumes" className="btn-primary" style={{ display: "inline-flex", padding: "0.45rem 1.25rem", fontSize: "0.8rem" }}>
                  Upload resume
                </Link>
              </div>
            )}
          </GlassCard>

          {/* Quick actions */}
          <GlassCard className="section-card" style={{ padding: "1.5rem" }}>
            <h2 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "0.95rem", color: "#f0f0f0", marginBottom: "1rem" }}>Quick Actions</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {[
                { href: "/jobs", label: "Browse open jobs", icon: BrainCircuit },
                { href: "/ai-coach", label: "Chat with AI Coach", icon: BrainCircuit },
                { href: "/mock-interview", label: "Start mock interview", icon: BrainCircuit },
              ].map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} style={{ display: "flex", alignItems: "center", gap: "0.75rem", padding: "0.75rem 1rem", background: "rgba(255,255,255,0.02)", borderRadius: "0.75rem", border: "1px solid rgba(255,255,255,0.05)", textDecoration: "none", transition: "border-color 0.2s" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = "rgba(254,1,154,0.3)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = "rgba(255,255,255,0.05)"; }}>
                  <Icon size={13} color="#FE019A" strokeWidth={1.5} />
                  <span style={{ fontSize: "0.82rem", color: "rgba(240,240,240,0.7)", fontWeight: 300 }}>{label}</span>
                  <ChevronRight size={12} color="rgba(240,240,240,0.3)" style={{ marginLeft: "auto" }} />
                </Link>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>

      {/* Job recommendations */}
      {(jobsData?.data ?? []).length > 0 && (
        <GlassCard className="section-card" style={{ padding: "1.5rem", marginTop: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
            <h2 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "0.95rem", color: "#f0f0f0" }}>
              Open Opportunities
            </h2>
            <Link href="/jobs" style={{ fontSize: "0.72rem", color: "#FE019A", textDecoration: "none" }}>Browse all</Link>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "0.75rem" }}>
            {(jobsData?.data ?? []).slice(0, 4).map((job: Record<string, unknown>) => (
              <Link key={job.id as string} href={`/jobs?view=${job.id}`} style={{ textDecoration: "none" }}>
                <div style={{ padding: "1rem 1.25rem", background: "rgba(255,255,255,0.02)", borderRadius: "0.875rem", border: "1px solid rgba(255,255,255,0.05)", transition: "border-color 0.2s" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(254,1,154,0.25)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(255,255,255,0.05)"; }}>
                  <div style={{ fontSize: "0.85rem", color: "#f0f0f0", fontWeight: 300, marginBottom: "0.25rem" }}>{job.title as string}</div>
                  <div style={{ fontSize: "0.72rem", color: "rgba(240,240,240,0.45)", marginBottom: "0.75rem" }}>{job.companyName as string ?? "Company"}</div>
                  <div style={{ display: "flex", gap: "0.375rem", flexWrap: "wrap" }}>
                    {!!job.remoteType && <span className="chip chip-neutral" style={{ fontSize: "0.65rem" }}>{job.remoteType as string}</span>}
                    {!!job.seniority && <span className="chip chip-neutral" style={{ fontSize: "0.65rem" }}>{job.seniority as string}</span>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </GlassCard>
      )}
    </div>
  );
}

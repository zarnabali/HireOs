"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { jobsApi } from "@/lib/api/recruiter";
import { candidateApi } from "@/lib/api/candidate";
import { aiApi } from "@/lib/api/ai";
import { useAuthStore } from "@/lib/stores/authStore";
import type { NormalizedJob } from "@/lib/api/normalizers";
import { GlassCard } from "@/components/layout/GlassCard";
import { DeepAgentTrace } from "@/components/ai/DeepAgentTrace";
import { HireOSSelect } from "@/components/ui/hireos-select";
import { toast } from "sonner";
import {
  Bookmark,
  Bot,
  BriefcaseBusiness,
  Building2,
  ChevronRight,
  Clock,
  DollarSign,
  Filter,
  Layers3,
  MapPin,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";

const remoteTypes = ["", "onsite", "hybrid", "remote"];
const seniorityLevels = ["", "intern", "junior", "mid", "senior", "lead", "principal"];
const employmentTypes = ["", "full_time", "part_time", "contract", "internship"];
type RemoteType = "onsite" | "hybrid" | "remote";
type Seniority = "intern" | "junior" | "mid" | "senior" | "lead" | "principal";
type EmploymentType = "full_time" | "part_time" | "contract" | "internship";
type JobMatch = {
  jobId?: string;
  matchScore?: number;
  matchedSkills?: string[];
  missingSkills?: string[];
  reasons?: string[];
  confidence?: number;
};
type MatchResultMeta = {
  persistence?: {
    attempted?: number;
    saved?: number;
    status?: string;
  };
  matchRun?: {
    totalJobsConsidered?: number;
    totalMatches?: number;
    generatedAt?: string;
  };
};

function label(value?: string) {
  return value ? value.replace(/_/g, " ") : "";
}

function formatSalary(job: NormalizedJob) {
  const min = job.salaryMin;
  const max = job.salaryMax;
  if (!min && !max) return "Salary not listed";
  const currency = job.currency ?? "PKR";
  const fmt = (value: number) => `${currency} ${Math.round(value / 1000)}k`;
  if (min && max) return `${fmt(min)} - ${fmt(max)}`;
  if (min) return `${fmt(min)}+`;
  return `Up to ${fmt(max!)}`;
}

function arrayFrom(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function normalizeMatch(value: unknown): JobMatch | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const jobId = typeof raw.jobId === "string" ? raw.jobId : typeof raw.job_id === "string" ? raw.job_id : undefined;
  const matchScore = typeof raw.matchScore === "number" ? raw.matchScore : typeof raw.match_score === "number" ? raw.match_score : undefined;
  return {
    jobId,
    matchScore,
    matchedSkills: arrayFrom(raw.matchedSkills ?? raw.matched_skills).map(String),
    missingSkills: arrayFrom(raw.missingSkills ?? raw.missing_skills).map(String),
    reasons: arrayFrom(raw.reasons).map(String),
    confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
  };
}

function matchesFromResult(result: unknown): JobMatch[] {
  const raw = result && typeof result === "object" && !Array.isArray(result) ? result as Record<string, unknown> : {};
  const data = raw.data && typeof raw.data === "object" && !Array.isArray(raw.data) ? raw.data as Record<string, unknown> : {};
  return arrayFrom(raw.matches ?? data.matches).map(normalizeMatch).filter((match): match is JobMatch => Boolean(match?.jobId));
}

function metaFromResult(result: unknown): MatchResultMeta {
  return result && typeof result === "object" && !Array.isArray(result) ? result as MatchResultMeta : {};
}

export default function JobsPage() {
  const [filters, setFilters] = useState({ q: "", location: "", remoteType: "", seniority: "", employmentType: "" });
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchByJobId, setMatchByJobId] = useState<Record<string, JobMatch>>({});
  const [lastMatchResumeId, setLastMatchResumeId] = useState<string | null>(null);
  const [lastMatchSummary, setLastMatchSummary] = useState<string | null>(null);
  const [lastAgentRun, setLastAgentRun] = useState<Record<string, unknown> | null>(null);
  const { user } = useAuthStore();

  const { data: resumes = [] } = useQuery({
    queryKey: ["candidate-resumes"],
    queryFn: candidateApi.listResumes,
  });

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["jobs", filters],
    queryFn: () =>
      jobsApi.listOpenJobs({
        limit: 100,
        q: filters.q || undefined,
        location: filters.location || undefined,
        remoteType: filters.remoteType ? (filters.remoteType as RemoteType) : undefined,
        seniority: filters.seniority ? (filters.seniority as Seniority) : undefined,
        employmentType: filters.employmentType ? (filters.employmentType as EmploymentType) : undefined,
      }),
    staleTime: 10000,
  });

  const jobs: NormalizedJob[] = useMemo(() => data?.data ?? [], [data?.data]);
  const selectedJob = useMemo(
    () => jobs.find((job) => job.id === selectedJobId) ?? jobs[0] ?? null,
    [jobs, selectedJobId]
  );
  const remoteCount = jobs.filter((job) => job.remoteType === "remote").length;
  const companies = new Set(jobs.map((job) => job.companyName).filter(Boolean)).size;

  const handleSave = async (jobId: string) => {
    setSavingId(jobId);
    try {
      await jobsApi.saveJob(jobId);
      toast.success("Job saved");
    } catch {
      toast.error("Could not save job");
    } finally {
      setSavingId(null);
    }
  };

  const handleApply = async (jobId: string) => {
    setApplyingId(jobId);
    try {
      await jobsApi.applyToJob(jobId, {});
      toast.success("Application submitted");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? "Application failed";
      toast.error(msg);
    } finally {
      setApplyingId(null);
    }
  };

  const handleAIMatch = async () => {
    if (!user) return toast.error("Not logged in");
    const primaryResume = (resumes as { id: string; is_primary?: boolean }[]).find(r => r.is_primary) ?? (resumes as { id: string }[])[0];
    if (!primaryResume) return toast.error("Please upload a resume first to use AI matching.");

    setMatchLoading(true);
    setMatchByJobId({});
    setLastMatchResumeId(null);
    setLastMatchSummary(null);
    setLastAgentRun(null);
    try {
      const result = await aiApi.matchJobs({ resumeId: primaryResume.id, filters, limit: 100 });
      const resultObj = result && typeof result === "object" && !Array.isArray(result) ? result as Record<string, unknown> : {};
      const matches = matchesFromResult(result);
      const meta = metaFromResult(result);
      setLastAgentRun(resultObj.agentRun && typeof resultObj.agentRun === "object" ? resultObj.agentRun as Record<string, unknown> : null);
      setMatchByJobId(Object.fromEntries(matches.map((match) => [match.jobId!, match])));
      setLastMatchResumeId(primaryResume.id);
      setLastMatchSummary(
        `${meta.matchRun?.totalJobsConsidered ?? matches.length} jobs checked - ${meta.persistence?.saved ?? 0} saved - ${meta.matchRun?.generatedAt ? new Date(meta.matchRun.generatedAt).toLocaleTimeString() : "fresh run"}`
      );
      toast.success(`AI matching complete - ${matches.length} jobs ranked, ${meta.persistence?.saved ?? 0} saved.`);
    } catch (err: unknown) {
      const errorLike = err as { response?: { data?: { error?: { message?: string; details?: unknown } } }; message?: string };
      const apiErr = errorLike.response?.data?.error;
      const msg = apiErr?.message ?? errorLike.message ?? "AI matching failed";
      const details = apiErr?.details;
      toast.error(`${msg}${details ? ` - ${JSON.stringify(details).slice(0, 120)}` : ""}`, { duration: 8000 });
    } finally {
      setMatchLoading(false);
    }
  };

  const clearFilters = () => setFilters({ q: "", location: "", remoteType: "", seniority: "", employmentType: "" });

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-8">
      <div className="mb-6 grid gap-4 xl:grid-cols-[1fr_360px]">
        <GlassCard
          style={{
            padding: "1.6rem",
            background: "linear-gradient(135deg, rgba(254,1,154,0.12), rgba(255,255,255,0.03) 42%, rgba(125,211,252,0.045))",
          }}
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#FE019A]/25 bg-[#FE019A]/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.12em] text-[#FE019A]">
                <BriefcaseBusiness size={12} />
                Live marketplace
              </div>
              <h1 className="text-4xl font-light tracking-[-0.04em] text-white">
                Open roles, <em className="text-[#FE019A]">ranked for action</em>
              </h1>
              <p className="mt-2 max-w-2xl text-sm font-light leading-6 text-white/45">
                Browse company roles from the backend job database. Company names, salary ranges, skills, and applications now use normalized API data instead of UI placeholders.
              </p>
            </div>
            <button className="btn-primary shrink-0" onClick={handleAIMatch} disabled={matchLoading}>
              {matchLoading ? <Clock size={14} /> : <Bot size={14} />}
              {matchLoading ? "Matching..." : "AI Match Jobs"}
            </button>
          </div>
          {lastMatchSummary && (
            <div className="mb-4 inline-flex rounded-full border border-white/[0.07] bg-black/25 px-3 py-1 text-xs font-light text-white/45">
              Last AI run: {lastMatchSummary}
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-3">
            {[
              ["Open positions", jobs.length],
              ["Companies", companies],
              ["Remote roles", remoteCount],
            ].map(([name, value]) => (
              <div key={name} className="rounded-2xl border border-white/[0.06] bg-black/25 p-4">
                <div className="text-2xl font-light tracking-[-0.05em] text-white">{value}</div>
                <div className="mt-1 text-xs uppercase tracking-[0.1em] text-white/35">{name}</div>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard style={{ padding: "1.35rem" }}>
          <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
            <Sparkles size={14} className="text-[#FE019A]" />
            Search posture
          </div>
          <div className="space-y-3">
            <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
              <div className="text-sm font-light text-white">{filters.q || "All roles"}</div>
              <div className="mt-1 text-xs text-white/40">Keyword focus</div>
            </div>
            <div className="flex flex-wrap gap-2">
              {[filters.remoteType, filters.seniority, filters.employmentType, filters.location].filter(Boolean).map((item) => (
                <span key={item} className="chip chip-pink">{label(item)}</span>
              ))}
              {![filters.remoteType, filters.seniority, filters.employmentType, filters.location].some(Boolean) && (
                <span className="chip chip-neutral">No filters</span>
              )}
            </div>
          </div>
        </GlassCard>
      </div>

      <GlassCard variant="sm" className="mb-4" style={{ padding: "0.85rem 1rem" }}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Search size={16} className="text-white/35" />
            <input
              type="text"
              value={filters.q}
              onChange={(e) => setFilters((current) => ({ ...current, q: e.target.value }))}
              placeholder="Search jobs, skills, descriptions, companies"
              className="min-w-0 flex-1 bg-transparent text-sm font-light text-white outline-none placeholder:text-white/25"
              onKeyDown={(e) => e.key === "Enter" && refetch()}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost px-4 py-2 text-xs" onClick={() => setShowFilters((value) => !value)}>
              <SlidersHorizontal size={13} />
              Filters
            </button>
            <button className="btn-ghost px-4 py-2 text-xs" onClick={() => refetch()}>
              <Filter size={13} />
              Search
            </button>
          </div>
        </div>
      </GlassCard>

      {showFilters && (
        <GlassCard variant="sm" className="mb-5" style={{ padding: "1rem" }}>
          <div className="grid gap-3 md:grid-cols-5">
            <HireOSSelect
              value={filters.remoteType}
              onChange={(value) => setFilters((current) => ({ ...current, remoteType: value }))}
              options={remoteTypes.map((type) => ({ value: type, label: type ? label(type) : "Any work mode" }))}
            />
            <HireOSSelect
              value={filters.seniority}
              onChange={(value) => setFilters((current) => ({ ...current, seniority: value }))}
              options={seniorityLevels.map((level) => ({ value: level, label: level ? label(level) : "Any seniority" }))}
            />
            <HireOSSelect
              value={filters.employmentType}
              onChange={(value) => setFilters((current) => ({ ...current, employmentType: value }))}
              options={employmentTypes.map((type) => ({ value: type, label: label(type) || "Any type" }))}
            />
            <input value={filters.location} onChange={(e) => setFilters((current) => ({ ...current, location: e.target.value }))} className="input-field" placeholder="Location" />
            <button className="btn-ghost px-4 py-2 text-xs" onClick={clearFilters}>
              <X size={13} />
              Clear
            </button>
          </div>
        </GlassCard>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_430px]">
        <div className="space-y-3">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-[132px] rounded-[1.25rem] bg-white/[0.04]" style={{ animation: "pulse 1.5s ease infinite" }} />
            ))
          ) : jobs.length === 0 ? (
            <GlassCard style={{ padding: "3rem", textAlign: "center" }}>
              <p className="text-sm font-light text-white/40">No jobs found matching your criteria.</p>
            </GlassCard>
          ) : (
            jobs.map((job) => {
              const selected = selectedJob?.id === job.id;
              const match = matchByJobId[job.id];
              const signal = match?.matchScore;
              return (
                <div
                  key={job.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedJobId(job.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedJobId(job.id);
                    }
                  }}
                  className="w-full text-left transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div
                    className="rounded-[1.25rem] border p-4"
                    style={{
                      borderColor: selected ? "rgba(254,1,154,0.42)" : "rgba(255,255,255,0.07)",
                      background: selected
                        ? "linear-gradient(135deg, rgba(254,1,154,0.12), rgba(255,255,255,0.03))"
                        : "rgba(255,255,255,0.025)",
                    }}
                  >
                    <div className="grid gap-4 lg:grid-cols-[1fr_170px] lg:items-center">
                      <div className="min-w-0">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <span className="text-base font-light text-white">{job.title}</span>
                          {job.seniority && <span className="chip chip-neutral">{label(job.seniority)}</span>}
                        </div>
                        <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-white/45">
                          <span className="inline-flex items-center gap-1 text-[#FE019A]">
                            <Building2 size={12} />
                            {job.companyName ?? "Company not attached"}
                          </span>
                          {job.location && <span className="inline-flex items-center gap-1"><MapPin size={12} />{job.location}</span>}
                          {job.employmentType && <span className="inline-flex items-center gap-1"><BriefcaseBusiness size={12} />{label(job.employmentType)}</span>}
                          <span className="inline-flex items-center gap-1 text-green-300"><DollarSign size={12} />{formatSalary(job)}</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(job.skills ?? []).slice(0, 6).map((skill) => <span key={skill} className="chip chip-pink">{skill}</span>)}
                          {(job.skills?.length ?? 0) > 6 && <span className="chip chip-neutral">+{(job.skills?.length ?? 0) - 6}</span>}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-white/[0.06] bg-black/25 p-3">
                        <div className="mb-2 flex items-center justify-between text-[0.68rem] uppercase tracking-[0.1em] text-white/35">
                          <span>AI match</span>
                          <span className={signal !== undefined ? "text-[#FE019A]" : "text-white/35"}>
                            {signal !== undefined ? `${signal}%` : "Not run"}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.07]">
                          <div className="h-full rounded-full bg-[#FE019A]" style={{ width: `${signal ?? 0}%` }} />
                        </div>
                        {match?.reasons?.[0] && (
                          <p className="mt-2 line-clamp-2 text-[0.68rem] leading-4 text-white/45">{match.reasons[0]}</p>
                        )}
                        {!match && (
                          <p className="mt-2 text-[0.68rem] leading-4 text-white/30">
                            Run AI Match Jobs to score this role against your resume.
                          </p>
                        )}
                        <div className="mt-3 flex justify-end gap-2">
                          <button
                            type="button"
                            className="btn-ghost px-3 py-2"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleSave(job.id);
                            }}
                            disabled={savingId === job.id}
                            aria-label="Save job"
                          >
                            {savingId === job.id ? <Clock size={13} /> : <Bookmark size={13} />}
                          </button>
                          <ChevronRight size={16} className="mt-2 text-white/30" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {selectedJob && (
          <div className="space-y-4 xl:sticky xl:top-20">
          <GlassCard style={{ padding: "1.35rem", height: "fit-content" }}>
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <div className="mb-2 text-xs uppercase tracking-[0.1em] text-white/35">Selected role</div>
                <h2 className="text-2xl font-light leading-tight tracking-[-0.04em] text-white">{selectedJob.title}</h2>
                <div className="mt-2 flex items-center gap-2 text-sm text-[#FE019A]">
                  <Building2 size={14} />
                  {selectedJob.companyName ?? "Company not attached"}
                </div>
              </div>
              <button className="btn-ghost px-3 py-2" onClick={() => handleSave(selectedJob.id)} disabled={savingId === selectedJob.id}>
                <Bookmark size={14} />
              </button>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-2">
              {[
                ["Location", selectedJob.location ?? "Not listed"],
                ["Work mode", label(selectedJob.remoteType) || "Not listed"],
                ["Type", label(selectedJob.employmentType) || "Not listed"],
                ["Salary", formatSalary(selectedJob)],
              ].map(([name, value]) => (
                <div key={name} className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3">
                  <div className="text-[0.65rem] uppercase tracking-[0.1em] text-white/30">{name}</div>
                  <div className="mt-1 text-sm font-light text-white/70">{value}</div>
                </div>
              ))}
            </div>

            {selectedJob.description && (
              <div className="mb-5">
                <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/35">
                  <Layers3 size={13} />
                  Description
                </div>
                <p className="max-h-[220px] overflow-auto pr-2 text-sm font-light leading-6 text-white/58">
                  {selectedJob.description}
                </p>
              </div>
            )}

            {!!selectedJob.skills?.length && (
              <div className="mb-5">
                <div className="mb-2 text-xs uppercase tracking-[0.1em] text-white/35">Required skills</div>
                <div className="flex flex-wrap gap-2">
                  {selectedJob.skills.map((skill) => <span key={skill} className="chip chip-pink">{skill}</span>)}
                </div>
              </div>
            )}

            {!!selectedJob.niceToHaveSkills?.length && (
              <div className="mb-5">
                <div className="mb-2 text-xs uppercase tracking-[0.1em] text-white/35">Nice to have</div>
                <div className="flex flex-wrap gap-2">
                  {selectedJob.niceToHaveSkills.map((skill) => <span key={skill} className="chip chip-neutral">{skill}</span>)}
                </div>
              </div>
            )}

            {matchByJobId[selectedJob.id] && (
              <div className="mb-5 rounded-2xl border border-[#FE019A]/20 bg-[#FE019A]/[0.055] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="text-xs uppercase tracking-[0.1em] text-white/35">AI match result</div>
                  <div className="text-2xl font-light text-[#FE019A]">{matchByJobId[selectedJob.id].matchScore ?? "--"}%</div>
                </div>
                <p className="text-sm font-light leading-6 text-white/55">
                  {matchByJobId[selectedJob.id].reasons?.[0] ?? "AI matched this job against your extracted resume profile."}
                </p>
                {!!matchByJobId[selectedJob.id].matchedSkills?.length && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {matchByJobId[selectedJob.id].matchedSkills?.slice(0, 8).map((skill) => <span key={skill} className="chip chip-green">{skill}</span>)}
                  </div>
                )}
                {!!matchByJobId[selectedJob.id].missingSkills?.length && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {matchByJobId[selectedJob.id].missingSkills?.slice(0, 6).map((skill) => <span key={skill} className="chip chip-yellow">Missing {skill}</span>)}
                  </div>
                )}
              </div>
            )}

            {!matchByJobId[selectedJob.id] && lastMatchResumeId && (
              <div className="mb-5 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4 text-sm font-light text-white/40">
                This role was not returned in the latest AI match set for your selected resume.
              </div>
            )}

            <div className="flex gap-2">
              <button className="btn-primary flex-1" onClick={() => handleApply(selectedJob.id)} disabled={applyingId === selectedJob.id}>
                {applyingId === selectedJob.id ? <Clock size={14} /> : <Send size={14} />}
                {applyingId === selectedJob.id ? "Applying..." : "Apply now"}
              </button>
              <button className="btn-ghost px-4" onClick={() => setSelectedJobId(null)}>
                <X size={14} />
              </button>
            </div>
          </GlassCard>
          {lastAgentRun && <DeepAgentTrace run={lastAgentRun} />}
          </div>
        )}
      </div>
      <style>{`@keyframes pulse { 0%,100% { opacity: 0.6; } 50% { opacity: 0.3; } }`}</style>
    </div>
  );
}

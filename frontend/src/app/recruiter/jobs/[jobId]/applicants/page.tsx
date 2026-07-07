"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { recruiterApi } from "@/lib/api/recruiter";
import { aiApi } from "@/lib/api/ai";
import type { NormalizedApplicant } from "@/lib/api/normalizers";
import { GlassCard } from "@/components/layout/GlassCard";
import { HireOSSelect } from "@/components/ui/hireos-select";
import { toast } from "sonner";
import { BrainCircuit, ChevronDown, ChevronUp, CheckCircle2, XCircle, Star, Inbox } from "lucide-react";

const appStatuses = ["applied", "screening", "interview", "offer", "hired", "rejected", "withdrawn"];
const appStatusOptions = appStatuses.map((status) => ({
  value: status,
  label: status.charAt(0).toUpperCase() + status.slice(1),
}));
const statusColors: Record<string, string> = {
  applied: "chip-blue",
  screening: "chip-yellow",
  interview: "chip-pink",
  offer: "chip-green",
  hired: "chip-green",
  rejected: "chip-red",
  withdrawn: "chip-neutral",
};

export default function ApplicantsPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const qc = useQueryClient();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [scoring, setScoring] = useState(false);

  const { data: applicants = [], isLoading } = useQuery<NormalizedApplicant[]>({
    queryKey: ["job-applicants", jobId],
    queryFn: () => recruiterApi.listApplicants(jobId),
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ appId, status }: { appId: string; status: string }) =>
      recruiterApi.updateApplicationStatus(appId, { status }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["job-applicants", jobId] }); toast.success("Status updated"); },
  });

  const handleScoreAll = async () => {
    setScoring(true);
    try {
      await aiApi.scoreCandidates({ jobId });
      qc.invalidateQueries({ queryKey: ["job-applicants", jobId] });
      toast.success("Candidates scored!");
    } catch {
      toast.error("Scoring failed — ensure AI-Service is running");
    } finally {
      setScoring(false);
    }
  };

  const getScoreColor = (score?: number) => {
    if (!score) return "rgba(240,240,240,0.4)";
    if (score >= 80) return "#22c55e";
    if (score >= 60) return "#fbbf24";
    return "#f87171";
  };

  return (
    <div style={{ maxWidth: 1000, margin: "0 auto", padding: "2rem 1.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2rem" }}>
        <div>
          <h1 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.8rem", letterSpacing: "-0.03em", color: "#f0f0f0" }}>
            Applicants
          </h1>
          <p style={{ fontSize: "0.82rem", color: "rgba(240,240,240,0.4)", fontWeight: 300 }}>
            {applicants.length} total applicants
          </p>
        </div>
        <button className="btn-primary" onClick={handleScoreAll} disabled={scoring} style={{ fontSize: "0.82rem" }}>
          {scoring ? (
            <><div style={{ width: 12, height: 12, border: "1.5px solid rgba(0,0,0,0.3)", borderTop: "1.5px solid #000", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} /> Scoring…</>
          ) : (
            <><BrainCircuit size={14} /> Score All with AI</>
          )}
        </button>
      </div>

      {isLoading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {[1, 2, 3].map((n) => <div key={n} style={{ height: 90, borderRadius: "1.25rem", background: "rgba(255,255,255,0.04)", animation: "pulse 1.5s ease infinite" }} />)}
        </div>
      ) : applicants.length === 0 ? (
        <GlassCard style={{ padding: "4rem", textAlign: "center" }}>
          <Inbox size={36} color="rgba(240,240,240,0.2)" strokeWidth={1} style={{ marginBottom: "1rem" }} />
          <p style={{ fontSize: "0.9rem", color: "rgba(240,240,240,0.4)", fontWeight: 300 }}>No applicants yet</p>
        </GlassCard>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {applicants.map((app) => {
            const isExpanded = expandedId === app.id;
            const score = app.aiScore?.score;
            const candidate = app.candidate;

            return (
              <GlassCard key={app.id}>
                <div style={{ padding: "1.25rem 1.5rem", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "1rem", flex: 1 }}>
                    {/* Score ring */}
                    <svg width={48} height={48} viewBox="0 0 48 48" style={{ flexShrink: 0 }}>
                      <circle cx={24} cy={24} r={19} fill="none" strokeWidth={3} stroke="rgba(255,255,255,0.06)" />
                      {score !== undefined && (
                        <circle cx={24} cy={24} r={19} fill="none" strokeWidth={3}
                          stroke={getScoreColor(score)} strokeLinecap="round"
                          strokeDasharray={`${2 * Math.PI * 19}`}
                          strokeDashoffset={`${2 * Math.PI * 19 * (1 - score / 100)}`}
                          transform="rotate(-90 24 24)"
                        />
                      )}
                      <text x={24} y={28} textAnchor="middle" fill={score ? getScoreColor(score) : "rgba(240,240,240,0.3)"} fontSize={9} fontFamily="Helvetica Neue" fontWeight={300}>
                        {score ?? "—"}
                      </text>
                    </svg>

                    <div>
                      <div style={{ fontSize: "0.88rem", color: "#f0f0f0", fontWeight: 300 }}>{candidate?.fullName ?? "Candidate"}</div>
                      <div style={{ fontSize: "0.72rem", color: "rgba(240,240,240,0.45)", marginTop: "0.125rem" }}>{candidate?.headline ?? candidate?.email ?? ""}</div>
                      {candidate?.skills && candidate.skills.length > 0 && (
                        <div style={{ display: "flex", gap: "0.3rem", flexWrap: "wrap", marginTop: "0.375rem" }}>
                          {candidate.skills.slice(0, 4).map((s) => <span key={s} className="chip chip-neutral" style={{ fontSize: "0.6rem" }}>{s}</span>)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "0.625rem", flexShrink: 0 }}>
                    <HireOSSelect
                      value={app.status ?? "applied"}
                      onChange={(status) => updateStatusMutation.mutate({ appId: app.id, status })}
                      options={appStatusOptions}
                      className="w-[150px]"
                      triggerClassName="min-h-0 px-3 py-2 text-xs"
                    />
                    <span className={`chip ${statusColors[app.status ?? "applied"] ?? "chip-neutral"}`} style={{ fontSize: "0.62rem" }}>
                      {app.status ?? "applied"}
                    </span>
                    <button className="btn-ghost" style={{ padding: "0.35rem" }} onClick={() => setExpandedId(isExpanded ? null : app.id)}>
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  </div>
                </div>

                {/* Expanded AI score breakdown */}
                {isExpanded && app.aiScore && (
                  <div style={{ borderTop: "1px solid rgba(255,255,255,0.06)", padding: "1.25rem 1.5rem" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
                      <div>
                        <h3 style={{ fontSize: "0.72rem", color: "rgba(240,240,240,0.5)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.625rem" }}>Matched Requirements</h3>
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.375rem" }}>
                          {(app.aiScore.matchedRequirements ?? []).map((req, i) => (
                            <div key={i} style={{ display: "flex", gap: "0.375rem", alignItems: "flex-start", fontSize: "0.78rem", color: "#4ade80" }}>
                              <CheckCircle2 size={11} style={{ flexShrink: 0, marginTop: 2 }} />{String(req)}
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <h3 style={{ fontSize: "0.72rem", color: "rgba(240,240,240,0.5)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.625rem" }}>Missing Requirements</h3>
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.375rem" }}>
                          {(app.aiScore.missingRequirements ?? []).map((req, i) => (
                            <div key={i} style={{ display: "flex", gap: "0.375rem", alignItems: "flex-start", fontSize: "0.78rem", color: "#f87171" }}>
                              <XCircle size={11} style={{ flexShrink: 0, marginTop: 2 }} />{String(req)}
                            </div>
                          ))}
                        </div>
                      </div>
                      {(app.aiScore.concerns ?? []).length > 0 && (
                        <div style={{ gridColumn: "1 / -1" }}>
                          <h3 style={{ fontSize: "0.72rem", color: "rgba(240,240,240,0.5)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.625rem" }}>Concerns</h3>
                          <div style={{ display: "flex", gap: "0.375rem", flexWrap: "wrap" }}>
                            {(app.aiScore.concerns ?? []).map((c, i) => <span key={i} className="chip chip-yellow" style={{ fontSize: "0.65rem" }}><Star size={8} />{String(c)}</span>)}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {isExpanded && !app.aiScore && (
                  <div style={{ borderTop: "1px solid rgba(255,255,255,0.06)", padding: "1.25rem 1.5rem", textAlign: "center" }}>
                    <p style={{ fontSize: "0.82rem", color: "rgba(240,240,240,0.35)" }}>Click <em>Score All with AI</em> to generate score breakdown</p>
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>
      )}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } } @keyframes pulse { 0%,100% { opacity: 0.6; } 50% { opacity: 0.3; } }`}</style>
    </div>
  );
}

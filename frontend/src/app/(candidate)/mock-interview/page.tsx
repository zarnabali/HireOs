"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { aiApi } from "@/lib/api/ai";
import { jobsApi } from "@/lib/api/recruiter";
import { GlassCard } from "@/components/layout/GlassCard";
import { DeepAgentTrace } from "@/components/ai/DeepAgentTrace";
import { toast } from "sonner";
import { Mic, ChevronRight, CheckCircle2, Star, RotateCcw } from "lucide-react";

interface InterviewQuestion {
  id?: string;
  question: string;
  type?: string;
  difficulty?: string;
  rubric?: string;
  expectedSignals?: string[];
}

interface EvaluationResult {
  scores?: Record<string, number>;
  feedback?: string;
  nextQuestionHint?: string;
  overallScore?: number;
}

type Stage = "setup" | "interview" | "complete";

export default function MockInterviewPage() {
  const [stage, setStage] = useState<Stage>("setup");
  const [selectedJobId, setSelectedJobId] = useState("");
  const [focusAreas, setFocusAreas] = useState<string[]>([]);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answer, setAnswer] = useState("");
  const [evaluations, setEvaluations] = useState<EvaluationResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastAgentRun, setLastAgentRun] = useState<Record<string, unknown> | null>(null);
  const [sessionId] = useState(() => `session-${Date.now()}`);

  const { data: jobsData } = useQuery({
    queryKey: ["public-jobs-interview"],
    queryFn: () => jobsApi.listOpenJobs({ limit: 50 }),
  });
  const jobs = jobsData?.data ?? [];

  const focusOptions = ["Technical", "Behavioral", "System Design", "Coding", "Leadership", "Communication"];

  const toggleFocus = (area: string) => {
    setFocusAreas((p) => p.includes(area) ? p.filter((a) => a !== area) : [...p, area]);
  };

  const startInterview = async () => {
    setLoading(true);
    try {
      const result = await aiApi.generateInterview({
        jobId: selectedJobId || undefined,
        focusAreas: focusAreas.length ? focusAreas : undefined,
      }) as ({ questions?: InterviewQuestion[]; agentRun?: Record<string, unknown> } | InterviewQuestion[]);
      const qs = Array.isArray(result) ? result : (result?.questions ?? []);
      setLastAgentRun(!Array.isArray(result) && result?.agentRun ? result.agentRun : null);
      if (qs.length === 0) throw new Error("No questions generated");
      setQuestions(qs);
      setCurrentIdx(0);
      setStage("interview");
    } catch {
      toast.error("Could not generate interview questions — ensure AI-Service is running");
      // Demo questions for development
      setQuestions([
        { question: "Tell me about a time you faced a significant technical challenge. How did you approach it?", type: "behavioral" },
        { question: "Explain the difference between REST and GraphQL APIs. When would you choose one over the other?", type: "technical" },
        { question: "Design a URL shortener system like bit.ly. Walk me through your approach.", type: "system_design" },
      ]);
      setStage("interview");
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = async () => {
    if (!answer.trim()) { toast.error("Please provide an answer"); return; }
    setLoading(true);
    try {
      const rawResult = await aiApi.evaluateMockInterview({
        sessionId,
        questionId: questions[currentIdx]?.id ?? `q${currentIdx}`,
        question: questions[currentIdx]?.question ?? "General interview question",
        transcript: answer,
      }) as Record<string, unknown>;
      
      // rawResult.score = integer quality score (0-100), rawResult.confidence = always 0.8 (model confidence)
      const data = (rawResult.data ?? rawResult) as Record<string, unknown>;
      const score = typeof rawResult.score === 'number' ? rawResult.score
        : typeof data.confidence === 'number' ? data.confidence
        : 0;
      const rawFeedback = data.feedback ?? rawResult.suggestions;
      const feedbackText = Array.isArray(rawFeedback) ? rawFeedback.join(" ")
        : typeof rawFeedback === 'string' ? rawFeedback
        : "No feedback available.";

      const evalRes: EvaluationResult = {
        overallScore: score,
        feedback: feedbackText,
        scores: {
          technical: typeof data.technicalScore === 'number' ? data.technicalScore : 0,
          communication: typeof data.communication === 'number' ? data.communication : 0,
          clarity: typeof data.clarity === 'number' ? data.clarity : 0,
          completeness: typeof data.completeness === 'number' ? data.completeness : 0,
        }
      };

      setEvaluations((p) => [...p, evalRes]);
      setAnswer("");
      if (currentIdx + 1 >= questions.length) {
        setStage("complete");
      } else {
        setCurrentIdx((p) => p + 1);
      }
    } catch {
      toast.error("Evaluation failed — skipping to next question");
      setEvaluations((p) => [...p, { feedback: "Evaluation unavailable", overallScore: 0 }]);
      setAnswer("");
      if (currentIdx + 1 >= questions.length) setStage("complete");
      else setCurrentIdx((p) => p + 1);
    } finally {
      setLoading(false);
    }
  };

  const avgScore = evaluations.length
    ? Math.round(evaluations.reduce((s, e) => s + (e.overallScore ?? 0), 0) / evaluations.length)
    : 0;

  // Setup
  if (stage === "setup") {
    return (
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "3rem 1.5rem" }}>
        <div style={{ marginBottom: "2.5rem", textAlign: "center" }}>
          <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 56, height: 56, borderRadius: "50%", background: "rgba(254,1,154,0.12)", border: "1px solid rgba(254,1,154,0.3)", marginBottom: "1rem" }}>
            <Mic size={24} color="#FE019A" />
          </div>
          <h1 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "2.2rem", letterSpacing: "-0.03em", color: "#f0f0f0", marginBottom: "0.5rem" }}>
            Mock Interview
          </h1>
          <p style={{ fontSize: "0.9rem", color: "rgba(240,240,240,0.5)", fontWeight: 300, maxWidth: 400, margin: "0 auto" }}>
            Practice with AI-generated, role-specific questions and get instant feedback.
          </p>
        </div>

        <GlassCard style={{ padding: "2.5rem", border: "1px solid rgba(254,1,154,0.15)", background: "linear-gradient(180deg, rgba(255,255,255,0.02) 0%, rgba(254,1,154,0.02) 100%)", boxShadow: "0 8px 32px rgba(0,0,0,0.2)" }}>
          <div style={{ marginBottom: "2rem" }}>
            <label style={{ display: "block", fontSize: "0.72rem", color: "#FE019A", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "0.75rem", fontWeight: 500 }}>
              Target Job Role (Optional)
            </label>
            <select value={selectedJobId} onChange={(e) => setSelectedJobId(e.target.value)} className="input-field" style={{ background: "rgba(0,0,0,0.2)", border: "1px solid rgba(255,255,255,0.1)", color: "#fff" }}>
              <option value="">General interview (no specific role)</option>
              {(jobs as { id: string; title: string; companyName?: string }[]).map((j) => (
                <option key={j.id} value={j.id}>{j.title} — {j.companyName ?? "Company"}</option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: "2.5rem" }}>
            <label style={{ display: "block", fontSize: "0.72rem", color: "#FE019A", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "1rem", fontWeight: 500 }}>
              Focus Areas
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem" }}>
              {focusOptions.map((area) => (
                <button
                  key={area}
                  onClick={() => toggleFocus(area)}
                  style={{
                    padding: "0.5rem 1rem",
                    borderRadius: "8px",
                    border: `1px solid ${focusAreas.includes(area) ? "#FE019A" : "rgba(255,255,255,0.1)"}`,
                    background: focusAreas.includes(area) ? "rgba(254,1,154,0.15)" : "rgba(255,255,255,0.03)",
                    color: focusAreas.includes(area) ? "#fff" : "rgba(240,240,240,0.6)",
                    fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif",
                    fontWeight: 400,
                    fontSize: "0.82rem",
                    cursor: "pointer",
                    transition: "all 0.2s ease-in-out",
                    boxShadow: focusAreas.includes(area) ? "0 0 12px rgba(254,1,154,0.3)" : "none",
                  }}
                >
                  {area}
                </button>
              ))}
            </div>
          </div>

          <button className="btn-primary" onClick={startInterview} disabled={loading} style={{ width: "100%", justifyContent: "center", padding: "1rem", fontSize: "0.9rem", boxShadow: "0 4px 14px rgba(254,1,154,0.4)" }}>
            {loading ? <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><RotateCcw size={16} className="animate-spin" /> Generating Questions...</span> : <><Mic size={16} /> Begin Interview</>}
          </button>
        </GlassCard>
      </div>
    );
  }

  // Interview
  if (stage === "interview") {
    const current = questions[currentIdx];
    const progress = ((currentIdx) / questions.length) * 100;

    return (
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "2rem 1.5rem" }}>
        {/* Progress */}
        <div style={{ marginBottom: "1.5rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.5rem" }}>
            <span style={{ fontSize: "0.72rem", color: "rgba(240,240,240,0.5)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Question {currentIdx + 1} of {questions.length}
            </span>
            <span style={{ fontSize: "0.72rem", color: "#FE019A" }}>{Math.round(progress)}%</span>
          </div>
          <div style={{ height: 2, background: "rgba(255,255,255,0.08)", borderRadius: "1px" }}>
            <div style={{ height: "100%", width: `${progress}%`, background: "#FE019A", borderRadius: "1px", transition: "width 0.5s ease" }} />
          </div>
        </div>

        {/* Question */}
        <GlassCard style={{ padding: "2rem", marginBottom: "1.25rem" }}>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
            {current?.type && <span className="chip chip-pink" style={{ fontSize: "0.62rem" }}>{current.type}</span>}
            {current?.difficulty && <span className="chip chip-neutral" style={{ fontSize: "0.62rem" }}>{current.difficulty}</span>}
          </div>
          <p style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.05rem", color: "#f0f0f0", lineHeight: 1.65 }}>
            {current?.question}
          </p>
          {current?.rubric && (
            <p style={{ fontSize: "0.75rem", color: "rgba(240,240,240,0.35)", marginTop: "0.75rem", fontStyle: "italic" }}>
              Hint: {current.rubric}
            </p>
          )}
        </GlassCard>

        {/* Answer */}
      <GlassCard style={{ padding: "1.5rem" }}>
          <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.5)", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "0.75rem" }}>
            Your Answer
          </label>
          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Type your answer here… Be as detailed as possible."
            rows={8}
            className="input-field"
            style={{ resize: "vertical", lineHeight: 1.7 }}
          />
          <div style={{ display: "flex", gap: "0.75rem", marginTop: "1rem" }}>
            <button className="btn-primary" style={{ flex: 1, justifyContent: "center" }} onClick={submitAnswer} disabled={loading || !answer.trim()}>
              {loading ? "Evaluating…" : <>Submit Answer <ChevronRight size={14} /></>}
            </button>
          </div>
        </GlassCard>
        {lastAgentRun && (
          <div style={{ marginTop: "1.25rem" }}>
            <DeepAgentTrace run={lastAgentRun} />
          </div>
        )}
      </div>
    );
  }

  // Complete
  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: "3rem 1.5rem" }}>
      <GlassCard style={{ padding: "3rem 2rem", textAlign: "center", border: "1px solid rgba(254,1,154,0.2)", background: "linear-gradient(180deg, rgba(254,1,154,0.05) 0%, rgba(255,255,255,0.02) 100%)" }}>
        <div style={{ width: 80, height: 80, borderRadius: "50%", background: "rgba(254,1,154,0.15)", border: "2px solid #FE019A", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1.5rem", boxShadow: "0 0 24px rgba(254,1,154,0.4)" }}>
          <CheckCircle2 size={36} color="#fff" strokeWidth={2} />
        </div>
        <h1 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "2.2rem", letterSpacing: "-0.03em", color: "#fff", marginBottom: "0.5rem" }}>
          Interview Complete
        </h1>
        <p style={{ fontSize: "0.9rem", color: "rgba(240,240,240,0.6)", marginBottom: "2.5rem" }}>
          You answered {questions.length} questions
        </p>

        <div style={{ background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "1.25rem", padding: "2rem", marginBottom: "2.5rem", display: "inline-block", minWidth: "200px" }}>
          <div style={{ fontSize: "3.5rem", fontWeight: 300, color: "#FE019A", letterSpacing: "-0.04em", lineHeight: 1 }}>{avgScore}<span style={{ fontSize: "1.5rem", color: "rgba(255,255,255,0.2)" }}>/100</span></div>
          <div style={{ fontSize: "0.75rem", color: "rgba(240,240,240,0.5)", textTransform: "uppercase", letterSpacing: "0.1em", marginTop: "0.5rem" }}>Average Score</div>
        </div>

        {evaluations.length > 0 && (
          <div style={{ textAlign: "left", marginBottom: "3rem" }}>
            <h3 style={{ fontFamily: "Helvetica Neue", fontWeight: 400, fontSize: "0.9rem", color: "#FE019A", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "1.5rem", borderBottom: "1px solid rgba(254,1,154,0.2)", paddingBottom: "0.75rem" }}>
              Detailed Feedback
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {evaluations.map((ev, i) => {
                const sc = ev.scores ?? {};
                const scoreColor = (ev.overallScore ?? 0) >= 70 ? "#4ade80" : (ev.overallScore ?? 0) >= 45 ? "#facc15" : "#f87171";
                return (
                  <div key={i} style={{ padding: "1.25rem", background: "rgba(0,0,0,0.2)", borderRadius: "0.75rem", border: "1px solid rgba(255,255,255,0.08)", borderLeft: `3px solid ${scoreColor}` }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.75rem" }}>
                      <span style={{ fontSize: "0.85rem", color: "rgba(240,240,240,0.9)", lineHeight: 1.4, flex: 1, paddingRight: "1rem" }}><span style={{ color: "rgba(255,255,255,0.4)" }}>Q{i + 1}:</span> {questions[i]?.question}</span>
                      <span style={{ display: "flex", alignItems: "center", gap: "0.25rem", fontSize: "1rem", color: scoreColor, fontWeight: 600, background: `${scoreColor}18`, padding: "0.25rem 0.6rem", borderRadius: "4px", whiteSpace: "nowrap" }}>
                        <Star size={12} fill={scoreColor} color={scoreColor} />{ev.overallScore ?? 0}/100
                      </span>
                    </div>
                    {/* Score bars */}
                    {Object.keys(sc).length > 0 && (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem 1rem", marginBottom: "0.75rem" }}>
                        {Object.entries(sc).map(([key, val]) => (
                          <div key={key}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.65rem", color: "rgba(240,240,240,0.4)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.2rem" }}>
                              <span>{key}</span><span>{val}</span>
                            </div>
                            <div style={{ height: 3, background: "rgba(255,255,255,0.08)", borderRadius: 2 }}>
                              <div style={{ height: "100%", width: `${Math.min(100, val)}%`, background: val >= 70 ? "#4ade80" : val >= 45 ? "#facc15" : "#f87171", borderRadius: 2, transition: "width 0.6s ease" }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {ev.feedback && <p style={{ fontSize: "0.8rem", color: "rgba(240,240,240,0.6)", lineHeight: 1.6 }}>{ev.feedback}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <button className="btn-ghost" onClick={() => { setStage("setup"); setQuestions([]); setEvaluations([]); setCurrentIdx(0); setAnswer(""); }} style={{ justifyContent: "center", padding: "0.75rem 1.5rem", fontSize: "0.9rem" }}>
          <RotateCcw size={16} />
          Start New Interview
        </button>
      </GlassCard>
      {lastAgentRun && (
        <div style={{ marginTop: "1.25rem" }}>
          <DeepAgentTrace run={lastAgentRun} />
        </div>
      )}
    </div>
  );
}

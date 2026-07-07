"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BrainCircuit,
  BriefcaseBusiness,
  CheckCircle2,
  Clock3,
  FileText,
  GraduationCap,
  Layers3,
  Loader2,
  Link as LinkIcon,
  ScanText,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { aiApi } from "@/lib/api/ai";
import { apiClient } from "@/lib/api/client";
import { candidateApi } from "@/lib/api/candidate";
import { GlassCard } from "@/components/layout/GlassCard";
import { experienceAchievements, experienceCompany, experienceDateRange, experienceTitle } from "@/lib/resumeStructured";

type Contact = {
  full_name?: string;
  email?: string;
  phone?: string;
  location?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
};

type Experience = {
  company?: string;
  title?: string;
  location?: string;
  start_date?: string;
  end_date?: string;
  achievements?: string[];
  description?: string;
};

type Education = {
  institution?: string;
  degree?: string;
  field?: string;
  start_date?: string;
  end_date?: string;
};

type Project = {
  name?: string;
  description?: string;
  technologies?: string[];
  url?: string;
};

type StructuredResume = {
  contact?: Contact;
  summary?: string;
  skills?: string[];
  experience?: Experience[];
  education?: Education[];
  projects?: Project[];
  certifications?: string[];
  languages?: string[];
  achievements?: string[];
};

type ResumeScore = {
  score: number;
  target_role?: string;
  breakdown?: Record<string, number>;
  suggestions?: unknown[];
  warnings?: string[];
  created_at?: string;
};

type Resume = {
  id: string;
  title: string;
  is_primary?: boolean;
  document_id?: string;
  created_at?: string;
  structured_data?: StructuredResume;
  resume_scores?: ResumeScore[];
  documents?: {
    id?: string;
    file_name?: string;
    mime_type?: string;
  };
};

type AnalysisResult = {
  score?: number;
  breakdown?: Record<string, number>;
  warnings?: string[];
  suggestions?: unknown[];
  persistence?: {
    resumeScore?: "saved" | "queued" | "failed";
  };
  data?: {
    matchedKeywords?: string[];
    missingKeywords?: string[];
    rewriteExamples?: unknown[];
  };
};

type ProcessingStage = "queued" | "uploading" | "extracting" | "analyzing" | "saving" | "complete" | "failed";

type ProcessingItem = {
  id: string;
  fileName: string;
  resumeId?: string;
  stage: ProcessingStage;
  progress: number;
  detail: string;
};

function latestScore(resume?: Resume) {
  return resume?.resume_scores?.[0]?.score;
}

function hasStructuredData(resume?: Resume) {
  const data = resume?.structured_data;
  return Boolean(
    data &&
      ((data.skills?.length ?? 0) ||
        (data.experience?.length ?? 0) ||
        (data.education?.length ?? 0) ||
        data.summary)
  );
}

function scoreLabel(score?: number) {
  if (score === undefined) return "Not analyzed";
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Strong";
  if (score >= 50) return "Needs focus";
  return "Needs repair";
}

function formatDateRange(item: Experience | Education) {
  return [item.start_date, item.end_date].filter(Boolean).join(" - ");
}

function suggestionText(value: unknown) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const item = value as Record<string, unknown>;
    return String(item.improved ?? item.suggestion ?? item.text ?? JSON.stringify(value));
  }
  return String(value);
}

function MetricBar({ label, value }: { label: string; value?: number }) {
  const pct = Math.max(0, Math.min(100, Number(value ?? 0)));
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-[0.7rem] uppercase tracking-[0.08em] text-white/40">
        <span>{label}</span>
        <span className="text-white/70">{pct}</span>
      </div>
      <div className="h-1.5 rounded-full bg-white/[0.06]">
        <div
          className="h-full rounded-full"
          style={{
            width: `${pct}%`,
            background: "linear-gradient(90deg, #FE019A, #7dd3fc)",
            boxShadow: "0 0 18px rgba(254,1,154,0.35)",
          }}
        />
      </div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-5 text-sm font-light text-white/40">{text}</div>;
}

function processingLabel(stage: ProcessingStage) {
  const labels: Record<ProcessingStage, string> = {
    queued: "Queued",
    uploading: "Uploading",
    extracting: "Extracting",
    analyzing: "Analyzing",
    saving: "Saving",
    complete: "Complete",
    failed: "Failed",
  };
  return labels[stage];
}

function ProcessingQueue({ item }: { item: ProcessingItem | null }) {
  if (!item) return null;
  const isActive = !["complete", "failed"].includes(item.stage);
  return (
    <GlassCard
      style={{
        padding: "1rem",
        marginBottom: "1.25rem",
        borderColor: item.stage === "failed" ? "rgba(248,113,113,0.35)" : "rgba(254,1,154,0.32)",
        background: "linear-gradient(135deg, rgba(254,1,154,0.095), rgba(255,255,255,0.025) 44%, rgba(125,211,252,0.045))",
      }}
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#FE019A]/25 bg-black/35">
            {isActive ? <Loader2 size={18} className="animate-spin text-[#FE019A]" /> : item.stage === "failed" ? <AlertTriangle size={18} className="text-red-300" /> : <CheckCircle2 size={18} className="text-green-300" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-sm font-light text-white">{item.fileName}</span>
              <span className={item.stage === "failed" ? "chip chip-red" : item.stage === "complete" ? "chip chip-green" : "chip chip-pink"}>
                {processingLabel(item.stage)}
              </span>
            </div>
            <p className="mt-1 text-xs font-light text-white/45">{item.detail}</p>
          </div>
        </div>
        <div className="w-full md:w-[320px]">
          <div className="mb-2 flex items-center justify-between text-[0.68rem] uppercase tracking-[0.1em] text-white/35">
            <span>AI pipeline</span>
            <span>{item.progress}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${item.progress}%`,
                background: item.stage === "failed" ? "#f87171" : "linear-gradient(90deg, #FE019A, #7dd3fc)",
                boxShadow: "0 0 22px rgba(254,1,154,0.4)",
              }}
            />
          </div>
        </div>
      </div>
    </GlassCard>
  );
}

export default function ResumesPage() {
  const qc = useQueryClient();
  const processCounterRef = useRef(0);
  const [uploading, setUploading] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Record<string, AnalysisResult>>({});
  const [analyzing, setAnalyzing] = useState<Record<string, boolean>>({});
  const [processingItem, setProcessingItem] = useState<ProcessingItem | null>(null);

  const { data: resumes = [], isLoading } = useQuery<Resume[]>({
    queryKey: ["candidate-resumes"],
    queryFn: candidateApi.listResumes,
  });

  const activeResume = useMemo(
    () => resumes.find((resume) => resume.id === activeId) ?? resumes.find((resume) => resume.is_primary) ?? resumes[0],
    [activeId, resumes]
  );
  const activeStructured = activeResume?.structured_data ?? {};
  const activeAnalysis = activeResume ? analysis[activeResume.id] : undefined;
  const activeScore = activeAnalysis?.score ?? latestScore(activeResume);

  const deleteMutation = useMutation({
    mutationFn: candidateApi.deleteResume,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["candidate-resumes"] });
      toast.success("Resume deleted");
    },
    onError: () => toast.error("Failed to delete resume"),
  });

  const setPrimaryMutation = useMutation({
    mutationFn: candidateApi.setPrimaryResume,
    onSuccess: (resume: Resume) => {
      setActiveId(resume.id);
      qc.invalidateQueries({ queryKey: ["candidate-resumes"] });
      qc.invalidateQueries({ queryKey: ["candidate-profile"] });
      toast.success("Primary resume updated");
    },
    onError: () => toast.error("Failed to set primary resume"),
  });

  const setProcess = useCallback((patch: Partial<ProcessingItem>) => {
    setProcessingItem((current) => {
      if (!current) {
        processCounterRef.current += 1;
        return {
          id: `process-${processCounterRef.current}`,
          fileName: "Resume",
          stage: "queued",
          progress: 4,
          detail: "Waiting for the AI pipeline",
          ...patch,
        };
      }
      return { ...current, ...patch };
    });
  }, []);

  const runAnalysis = useCallback(async (resumeId: string) => {
    setAnalyzing((prev) => ({ ...prev, [resumeId]: true }));
    setActiveId(resumeId);
    try {
      const resume = resumes.find((item) => item.id === resumeId);
      const documentId = resume?.document_id ?? resume?.documents?.id;
      processCounterRef.current += 1;
      setProcessingItem({
        id: `analysis-${resumeId}-${processCounterRef.current}`,
        fileName: resume?.documents?.file_name ?? resume?.title ?? "Resume",
        resumeId,
        stage: "queued",
        progress: 8,
        detail: "Resume analysis request is in the frontend queue",
      });

      if (resume && !hasStructuredData(resume)) {
        if (!documentId) {
          setProcess({
            stage: "failed",
            progress: 100,
            detail: "No source PDF/DOCX is linked to this resume. Upload the file again to extract it.",
          });
          toast.error("This resume has no source PDF/DOCX linked. Upload the resume again so extraction can run.");
          return;
        }

        setProcess({
          stage: "extracting",
          progress: 34,
          detail: "AI-Service is extracting text, sections, skills, education, projects, and experience.",
        });
        toast.info("Extracting PDF/DOCX content before analysis");
        await aiApi.extractResume({
          resumeId,
          documentId,
          title: resume.title,
          setPrimary: Boolean(resume.is_primary),
        });
        await qc.invalidateQueries({ queryKey: ["candidate-resumes"] });
      }

      setProcess({
        stage: "analyzing",
        progress: 68,
        detail: "Resume analyzer is scoring ATS quality, clarity, keywords, and measurable impact.",
      });
      const result = (await aiApi.analyzeResume({ resumeId })) as AnalysisResult;
      setAnalysis((prev) => ({ ...prev, [resumeId]: result }));
      setProcess({
        stage: "saving",
        progress: 88,
        detail: result.persistence?.resumeScore === "queued"
          ? "Analysis is ready. Supabase score persistence is still queued in the backend."
          : "Backend is saving the latest extraction and score to your profile.",
      });
      await qc.invalidateQueries({ queryKey: ["candidate-resumes"] });
      await qc.invalidateQueries({ queryKey: ["candidate-profile"] });
      setProcess({
        stage: "complete",
        progress: 100,
        detail: result.persistence?.resumeScore === "queued"
          ? "Analysis is ready. The saved score may appear after Supabase finishes accepting the write."
          : "Structured resume profile and analysis are ready.",
      });
      if (result.persistence?.resumeScore === "queued") {
        toast.success("Analysis is ready. Saving the score is still queued.");
      } else {
        toast.success("Extraction and analysis are ready");
      }
    } catch {
      setProcess({
        stage: "failed",
        progress: 100,
        detail: "The AI pipeline failed. Check that backend and AI-Service are running.",
      });
      toast.error("AI analysis failed. Check that backend and AI-Service are running.");
    } finally {
      setAnalyzing((prev) => ({ ...prev, [resumeId]: false }));
    }
  }, [qc, resumes, setProcess]);

  const handleFileUpload = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(file.type)) {
      toast.error("Please upload a PDF or DOCX resume");
      return;
    }

    setUploading(true);
    processCounterRef.current += 1;
    setProcessingItem({
      id: `upload-${processCounterRef.current}`,
      fileName: file.name,
      stage: "queued",
      progress: 5,
      detail: "Resume added to the frontend processing queue.",
    });
    try {
      const formData = new FormData();
      formData.append("file", file);
      setProcess({
        stage: "uploading",
        progress: 18,
        detail: "Uploading PDF/DOCX to the backend and Supabase Storage.",
      });
      const { data: uploadResponse } = await apiClient.post("/documents/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const documentId = uploadResponse.data?.id as string | undefined;
      if (!documentId) throw new Error("Upload did not return a document id");

      toast.info("Extracting resume data with Agentic Document Extraction");
      setProcess({
        stage: "extracting",
        progress: 42,
        detail: "Agentic Document Extraction is parsing the uploaded file.",
      });
      const extracted = await aiApi.extractResume({
        documentId,
        title: file.name.replace(/\.[^.]+$/, ""),
        setPrimary: resumes.length === 0,
      }) as { data?: { resume?: Resume }; resume?: Resume };
      const savedResume = extracted.data?.resume ?? extracted.resume;
      setProcess({
        resumeId: savedResume?.id,
        stage: "saving",
        progress: 62,
        detail: "Structured resume fields are being saved to your candidate profile.",
      });
      await qc.invalidateQueries({ queryKey: ["candidate-resumes"] });
      await qc.invalidateQueries({ queryKey: ["candidate-profile"] });

      if (savedResume?.id) {
        setActiveId(savedResume.id);
        await runAnalysis(savedResume.id);
      } else {
        setProcess({
          stage: "complete",
          progress: 100,
          detail: "Extraction finished. Refreshing the resume list.",
        });
        toast.success("Resume extracted. Refreshing resume list.");
      }
    } catch {
      setProcess({
        stage: "failed",
        progress: 100,
        detail: "Upload, extraction, or analysis failed before completion.",
      });
      toast.error("Upload or extraction failed. No stub resume was created.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }, [qc, resumes.length, runAnalysis, setProcess]);

  return (
    <div className="mx-auto max-w-[1380px] px-6 py-8">
      <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#FE019A]/25 bg-[#FE019A]/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.12em] text-[#FE019A]">
            <ScanText size={12} />
            Agentic Document Extraction
          </div>
          <h1 className="text-4xl font-light tracking-[-0.03em] text-white">
            Resume <em className="text-[#FE019A]">intelligence</em>
          </h1>
          <p className="mt-2 max-w-2xl text-sm font-light text-white/45">
            Upload a resume once. HireOS extracts the profile, saves it to your candidate record, scores quality, and lets you choose the primary resume used across the dashboard.
          </p>
        </div>

        <label htmlFor="resume-upload" className="btn-primary cursor-pointer">
          {uploading ? "Processing..." : <><Upload size={15} /> Upload PDF or DOCX</>}
        </label>
        <input id="resume-upload" type="file" accept=".pdf,.docx" onChange={handleFileUpload} className="hidden" disabled={uploading} />
      </div>

      <ProcessingQueue item={processingItem} />

      {isLoading ? (
        <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
          <div className="h-[520px] rounded-[1.5rem] bg-white/[0.04]" />
          <div className="h-[520px] rounded-[1.5rem] bg-white/[0.04]" />
        </div>
      ) : resumes.length === 0 ? (
        <GlassCard style={{ padding: "4rem", textAlign: "center" }}>
          <FileText size={42} className="mx-auto mb-4 text-white/20" strokeWidth={1.3} />
          <h2 className="text-2xl font-light text-white">No resume uploaded yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm font-light text-white/45">
            Add your first resume and HireOS will extract structured data, build your profile, and run an ATS quality analysis.
          </p>
          <label htmlFor="resume-upload-empty" className="btn-primary mt-6 cursor-pointer">
            <Upload size={15} />
            Upload resume
          </label>
          <input id="resume-upload-empty" type="file" accept=".pdf,.docx" onChange={handleFileUpload} className="hidden" />
        </GlassCard>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[390px_1fr]">
          <GlassCard style={{ padding: "1rem" }}>
            <div className="mb-3 flex items-center justify-between px-2">
              <h2 className="text-sm font-light uppercase tracking-[0.1em] text-white/50">Resume versions</h2>
              <span className="chip chip-neutral">{resumes.length}</span>
            </div>
            <div className="flex flex-col gap-3">
              {resumes.map((resume) => {
                const selected = activeResume?.id === resume.id;
                const score = latestScore(resume);
                return (
                  <button
                    key={resume.id}
                    type="button"
                    onClick={() => setActiveId(resume.id)}
                    className="text-left"
                    style={{
                      padding: "1rem",
                      borderRadius: "1.15rem",
                      border: selected ? "1px solid rgba(254,1,154,0.55)" : "1px solid rgba(255,255,255,0.07)",
                      background: selected ? "linear-gradient(135deg, rgba(254,1,154,0.13), rgba(255,255,255,0.035))" : "rgba(255,255,255,0.025)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-light text-white">{resume.title}</span>
                          {resume.is_primary && <span className="chip chip-pink"><Star size={9} /> Primary</span>}
                        </div>
                        <div className="mt-1 text-xs text-white/35">
                          {resume.documents?.file_name ?? "Resume document"}
                        </div>
                      </div>
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/30 text-sm font-light text-white">
                        {score ?? "--"}
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-between">
                      <span className={hasStructuredData(resume) ? "chip chip-green" : "chip chip-yellow"}>
                        {hasStructuredData(resume) ? "Extracted" : "Needs extraction"}
                      </span>
                      {processingItem?.resumeId === resume.id && !["complete", "failed"].includes(processingItem.stage) && (
                        <span className="chip chip-pink">
                          <Clock3 size={9} />
                          In queue
                        </span>
                      )}
                      <span className="text-xs uppercase tracking-[0.08em] text-white/35">{scoreLabel(score)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </GlassCard>

          {activeResume && (
            <div className="flex flex-col gap-5">
              <GlassCard style={{ padding: "1.35rem" }}>
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                  <div>
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      {activeResume.is_primary && <span className="chip chip-pink"><Star size={9} /> Primary resume</span>}
                      <span className={hasStructuredData(activeResume) ? "chip chip-green" : "chip chip-yellow"}>
                        {hasStructuredData(activeResume) ? "Structured profile saved" : "Extraction missing"}
                      </span>
                    </div>
                    <h2 className="text-2xl font-light tracking-[-0.03em] text-white">{activeResume.title}</h2>
                    <p className="mt-1 text-sm font-light text-white/40">
                      {activeResume.created_at ? new Date(activeResume.created_at).toLocaleDateString() : "Recently added"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {!activeResume.is_primary && (
                      <button className="btn-ghost px-4 py-2 text-xs" onClick={() => setPrimaryMutation.mutate(activeResume.id)} disabled={setPrimaryMutation.isPending}>
                        <Star size={13} />
                        Set primary
                      </button>
                    )}
                    <button className="btn-primary px-4 py-2 text-xs" onClick={() => runAnalysis(activeResume.id)} disabled={Boolean(analyzing[activeResume.id])}>
                      {analyzing[activeResume.id] ? <Loader2 size={13} className="animate-spin" /> : <BrainCircuit size={13} />}
                      {analyzing[activeResume.id] ? "Running..." : "Run extraction + analysis"}
                    </button>
                    {!activeResume.is_primary && (
                      <button className="btn-ghost px-3 py-2 text-xs text-red-300" onClick={() => deleteMutation.mutate(activeResume.id)}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </GlassCard>

              <div className="grid gap-5 xl:grid-cols-[300px_1fr]">
                <GlassCard style={{ padding: "1.35rem" }}>
                  <div className="mb-5 flex items-center justify-between">
                    <span className="text-xs uppercase tracking-[0.1em] text-white/45">Quality rating</span>
                    <Sparkles size={15} className="text-[#FE019A]" />
                  </div>
                  <div className="flex items-end gap-2">
                    <span className="text-6xl font-light tracking-[-0.07em] text-white">{activeScore ?? "--"}</span>
                    <span className="pb-3 text-sm font-light text-white/35">/100</span>
                  </div>
                  <div className="mt-2 text-sm uppercase tracking-[0.1em] text-[#FE019A]">{scoreLabel(activeScore)}</div>
                  <div className="mt-6 flex flex-col gap-4">
                    {Object.entries(activeAnalysis?.breakdown ?? activeResume.resume_scores?.[0]?.breakdown ?? {}).slice(0, 6).map(([key, value]) => (
                      <MetricBar key={key} label={key.replace(/([A-Z])/g, " $1")} value={Number(value)} />
                    ))}
                    {!activeAnalysis && !activeResume.resume_scores?.length && <EmptyState text="Run analysis to generate ATS, clarity, keyword, and achievement ratings." />}
                  </div>
                </GlassCard>

                <GlassCard style={{ padding: "1.35rem" }}>
                  <div className="mb-5 flex items-center gap-2">
                    <ScanText size={16} className="text-[#FE019A]" />
                    <h3 className="text-sm font-light uppercase tracking-[0.1em] text-white/55">Extracted resume profile</h3>
                  </div>

                  {hasStructuredData(activeResume) ? (
                    <div className="grid gap-4 md:grid-cols-2">
                      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4 md:col-span-2">
                        <div className="mb-2 text-xs uppercase tracking-[0.1em] text-white/35">Candidate</div>
                        <div className="text-xl font-light text-white">{activeStructured.contact?.full_name ?? "Name not extracted"}</div>
                        <div className="mt-2 flex flex-wrap gap-2 text-xs text-white/45">
                          {[activeStructured.contact?.email, activeStructured.contact?.phone, activeStructured.contact?.location].filter(Boolean).map((item) => (
                            <span key={item} className="chip chip-neutral normal-case">{item}</span>
                          ))}
                        </div>
                        {activeStructured.summary && <p className="mt-4 text-sm font-light leading-6 text-white/60">{activeStructured.summary}</p>}
                      </section>

                      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
                        <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/35">
                          <Layers3 size={13} /> Skills
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(activeStructured.skills ?? []).slice(0, 22).map((skill) => <span key={skill} className="chip chip-pink">{skill}</span>)}
                        </div>
                      </section>

                      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
                        <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/35">
                          <GraduationCap size={13} /> Education
                        </div>
                        <div className="flex flex-col gap-3">
                          {(activeStructured.education ?? []).map((item, index) => (
                            <div key={`${item.institution}-${index}`}>
                              <div className="text-sm font-light text-white">{item.institution ?? "Institution"}</div>
                              <div className="text-xs text-white/45">{[item.degree, item.field].filter(Boolean).join(" - ")}</div>
                              {formatDateRange(item) && <div className="text-xs text-white/30">{formatDateRange(item)}</div>}
                            </div>
                          ))}
                        </div>
                      </section>

                      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4 md:col-span-2">
                        <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/35">
                          <BriefcaseBusiness size={13} /> Experience
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          {(activeStructured.experience ?? []).map((item, index) => (
                            <div key={`${item.company}-${index}`} className="rounded-xl border border-white/[0.05] bg-black/20 p-4">
                              <div className="text-sm font-light text-white">{experienceTitle(item as Record<string, unknown>)}</div>
                              <div className="mt-1 text-xs text-[#FE019A]">{experienceCompany(item as Record<string, unknown>)}</div>
                              {experienceDateRange(item as Record<string, unknown>) && <div className="mt-1 text-xs text-white/35">{experienceDateRange(item as Record<string, unknown>)}</div>}
                              <ul className="mt-3 space-y-2 text-xs leading-5 text-white/55">
                                {experienceAchievements(item as Record<string, unknown>).slice(0, 3).map((achievement) => <li key={achievement}>{achievement}</li>)}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </section>

                      <section className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4 md:col-span-2">
                        <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/35">
                          <LinkIcon size={13} /> Projects
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          {(activeStructured.projects ?? []).map((project, index) => (
                            <div key={`${project.name}-${index}`} className="rounded-xl border border-white/[0.05] bg-black/20 p-4">
                              <div className="text-sm font-light text-white">{project.name ?? "Project"}</div>
                              {project.description && <p className="mt-2 text-xs leading-5 text-white/50">{project.description}</p>}
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                {(project.technologies ?? []).slice(0, 6).map((tech) => <span key={tech} className="chip chip-neutral">{tech}</span>)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    </div>
                  ) : (
                    <EmptyState text="No structured extraction is stored for this resume yet. Run extraction + analysis to parse the document and save the result." />
                  )}
                </GlassCard>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <GlassCard style={{ padding: "1.35rem" }}>
                  <div className="mb-4 flex items-center gap-2">
                    <AlertTriangle size={15} className="text-yellow-300" />
                    <h3 className="text-sm font-light uppercase tracking-[0.1em] text-white/55">Issues found</h3>
                  </div>
                  <div className="flex flex-col gap-3">
                    {(activeAnalysis?.warnings ?? activeResume.resume_scores?.[0]?.warnings ?? []).slice(0, 5).map((warning) => (
                      <div key={warning} className="rounded-2xl border border-yellow-300/15 bg-yellow-300/[0.04] p-4 text-sm font-light leading-6 text-white/65">
                        {warning}
                      </div>
                    ))}
                    {!(activeAnalysis?.warnings ?? activeResume.resume_scores?.[0]?.warnings ?? []).length && (
                      <div className="flex items-center gap-2 rounded-2xl border border-green-300/15 bg-green-300/[0.04] p-4 text-sm font-light text-green-200">
                        <CheckCircle2 size={15} /> No major warnings found yet.
                      </div>
                    )}
                  </div>
                </GlassCard>

                <GlassCard style={{ padding: "1.35rem" }}>
                  <div className="mb-4 flex items-center gap-2">
                    <BrainCircuit size={15} className="text-[#FE019A]" />
                    <h3 className="text-sm font-light uppercase tracking-[0.1em] text-white/55">Smart suggestions</h3>
                  </div>
                  <div className="flex flex-col gap-3">
                    {(activeAnalysis?.suggestions ?? activeResume.resume_scores?.[0]?.suggestions ?? []).slice(0, 6).map((suggestion, index) => (
                      <div key={index} className="rounded-2xl border border-[#FE019A]/15 bg-[#FE019A]/[0.045] p-4 text-sm font-light leading-6 text-white/65">
                        {suggestionText(suggestion)}
                      </div>
                    ))}
                    {!(activeAnalysis?.suggestions ?? activeResume.resume_scores?.[0]?.suggestions ?? []).length && (
                      <EmptyState text="Run analysis to generate targeted improvements and rewrite suggestions." />
                    )}
                  </div>
                </GlassCard>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  BrainCircuit,
  CheckCircle2,
  Database,
  FileText,
  Layers3,
  ScanText,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { GlassCard } from "@/components/layout/GlassCard";
import { candidateApi } from "@/lib/api/candidate";
import { experienceAchievements, experienceCompany, experienceTitle } from "@/lib/resumeStructured";

type Resume = {
  id: string;
  title: string;
  is_primary?: boolean;
  structured_data?: {
    contact?: { full_name?: string; email?: string; location?: string };
    summary?: string;
    skills?: string[];
    experience?: Array<{ title?: string; company?: string; achievements?: string[] }>;
    education?: Array<{ institution?: string; degree?: string; field?: string }>;
    projects?: Array<{ name?: string; description?: string; technologies?: string[] }>;
  };
  resume_scores?: Array<{ score?: number }>;
};

const pipeline = [
  { icon: Upload, label: "Upload", text: "Candidate uploads PDF or DOCX through the backend." },
  { icon: ScanText, label: "Extract", text: "AI-Service wraps Agentic-Document-Extraction-PDF and returns typed JSON." },
  { icon: Database, label: "Persist", text: "Backend saves extraction, resume structure, score, and profile fields." },
  { icon: BrainCircuit, label: "Analyze", text: "Resume analyzer scores ATS quality, clarity, keywords, and achievements." },
];

export default function DocumentExtractionPage() {
  const { data: resumes = [], isLoading } = useQuery<Resume[]>({
    queryKey: ["candidate-resumes"],
    queryFn: candidateApi.listResumes,
  });

  const primaryResume = resumes.find((resume) => resume.is_primary) ?? resumes[0];
  const structured = primaryResume?.structured_data ?? {};
  const hasData = Boolean(
    structured.summary ||
      structured.skills?.length ||
      structured.experience?.length ||
      structured.education?.length ||
      structured.projects?.length
  );

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-8">
      <div className="mb-8 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <GlassCard style={{ padding: "2rem", background: "radial-gradient(circle at 20% 0%, rgba(254,1,154,0.16), rgba(255,255,255,0.035) 36%, rgba(255,255,255,0.025))" }}>
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#FE019A]/25 bg-[#FE019A]/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.12em] text-[#FE019A]">
            <ShieldCheck size={12} />
            Controlled AI feature
          </div>
          <h1 className="max-w-3xl text-5xl font-light leading-tight tracking-[-0.045em] text-white">
            Agentic document <em className="text-[#FE019A]">extraction</em>
          </h1>
          <p className="mt-4 max-w-2xl text-sm font-light leading-6 text-white/50">
            This page shows the resume extraction feature as a HireOS AI-Service capability. The frontend calls backend only. The backend downloads the private document, calls AI-Service, validates the structured response, and persists it for candidate profile, dashboard, scoring, and job matching.
          </p>
          <Link href="/resumes" className="btn-primary mt-7">
            <FileText size={15} />
            Open resume workspace
          </Link>
        </GlassCard>

        <GlassCard style={{ padding: "1.5rem" }}>
          <div className="mb-5 flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-[0.1em] text-white/40">Current primary resume</div>
              <div className="mt-1 text-xl font-light text-white">{primaryResume?.title ?? "No resume selected"}</div>
            </div>
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#FE019A]/25 bg-[#FE019A]/10 text-xl font-light text-white">
              {primaryResume?.resume_scores?.[0]?.score ?? "--"}
            </div>
          </div>
          {hasData ? (
            <div className="space-y-3">
              <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
                <div className="text-xs uppercase tracking-[0.1em] text-white/35">Extracted identity</div>
                <div className="mt-2 text-lg font-light text-white">{structured.contact?.full_name ?? "Name missing"}</div>
                <div className="text-xs text-white/40">{structured.contact?.email ?? "Email missing"}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                {(structured.skills ?? []).slice(0, 12).map((skill) => <span key={skill} className="chip chip-pink">{skill}</span>)}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-yellow-300/15 bg-yellow-300/[0.04] p-4 text-sm font-light leading-6 text-white/55">
              No structured extraction is saved yet. Upload or re-run extraction from the resume workspace.
            </div>
          )}
        </GlassCard>
      </div>

      <div className="grid gap-5 lg:grid-cols-4">
        {pipeline.map(({ icon: Icon, label, text }, index) => (
          <GlassCard key={label} style={{ padding: "1.35rem" }}>
            <div className="mb-5 flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#FE019A]/25 bg-[#FE019A]/10">
                <Icon size={17} className="text-[#FE019A]" />
              </div>
              <span className="text-xs text-white/25">0{index + 1}</span>
            </div>
            <div className="text-lg font-light text-white">{label}</div>
            <p className="mt-2 text-sm font-light leading-6 text-white/45">{text}</p>
          </GlassCard>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <GlassCard style={{ padding: "1.35rem" }}>
          <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
            <Layers3 size={14} /> Experience
          </div>
          <div className="space-y-3">
            {(structured.experience ?? []).slice(0, 3).map((item, index) => (
              <div key={`${item.company}-${index}`} className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
                <div className="text-sm font-light text-white">{experienceTitle(item as Record<string, unknown>)}</div>
                <div className="mt-1 text-xs text-[#FE019A]">{experienceCompany(item as Record<string, unknown>)}</div>
                <div className="mt-2 text-xs leading-5 text-white/45">{experienceAchievements(item as Record<string, unknown>)[0] ?? "Achievement evidence will appear here."}</div>
              </div>
            ))}
            {!structured.experience?.length && <div className="text-sm font-light text-white/35">No experience extracted yet.</div>}
          </div>
        </GlassCard>

        <GlassCard style={{ padding: "1.35rem" }}>
          <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
            <CheckCircle2 size={14} /> Education
          </div>
          <div className="space-y-3">
            {(structured.education ?? []).slice(0, 3).map((item, index) => (
              <div key={`${item.institution}-${index}`} className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
                <div className="text-sm font-light text-white">{item.institution ?? "Institution"}</div>
                <div className="mt-1 text-xs text-white/45">{[item.degree, item.field].filter(Boolean).join(" - ")}</div>
              </div>
            ))}
            {!structured.education?.length && <div className="text-sm font-light text-white/35">No education extracted yet.</div>}
          </div>
        </GlassCard>

        <GlassCard style={{ padding: "1.35rem" }}>
          <div className="mb-4 flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-white/40">
            <BrainCircuit size={14} /> Projects
          </div>
          <div className="space-y-3">
            {(structured.projects ?? []).slice(0, 3).map((item, index) => (
              <div key={`${item.name}-${index}`} className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
                <div className="text-sm font-light text-white">{item.name ?? "Project"}</div>
                <div className="mt-1 text-xs leading-5 text-white/45">{item.description ?? "Project description will appear here."}</div>
              </div>
            ))}
            {!structured.projects?.length && <div className="text-sm font-light text-white/35">No projects extracted yet.</div>}
          </div>
        </GlassCard>
      </div>

      {isLoading && <div className="mt-5 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4 text-sm text-white/40">Loading extraction state...</div>}
    </div>
  );
}

"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { candidateApi } from "@/lib/api/candidate";
import { GlassCard } from "@/components/layout/GlassCard";
import { toast } from "sonner";
import { FileText, Save, User } from "lucide-react";
import { experienceCompany, experienceTitle } from "@/lib/resumeStructured";

const employmentTypes = ["full_time", "part_time", "contract", "internship", "freelance"];
const seniorityLevels = ["intern", "junior", "mid", "senior", "lead", "principal"];

interface Profile {
  fullName?: string;
  headline?: string;
  bio?: string;
  location?: string;
  skills?: string[];
  salaryExpectationMin?: number;
  salaryExpectationMax?: number;
  preferredEmploymentType?: string;
  preferredSeniority?: string;
  isAvailable?: boolean;
  linkedinUrl?: string;
  githubUrl?: string;
  portfolioUrl?: string;
}

interface Resume {
  id: string;
  title: string;
  is_primary?: boolean;
  structured_data?: {
    summary?: string;
    skills?: string[];
    contact?: {
      full_name?: string;
      location?: string;
      linkedin?: string;
      github?: string;
      portfolio?: string;
    };
    experience?: Array<{ title?: string; company?: string }>;
    education?: Array<{ institution?: string; degree?: string; field?: string }>;
  };
}

export default function ProfilePage() {
  const qc = useQueryClient();
  const { data: profile, isLoading } = useQuery<Profile>({ queryKey: ["candidate-profile"], queryFn: candidateApi.getProfile });
  const { data: resumes = [] } = useQuery<Resume[]>({ queryKey: ["candidate-resumes"], queryFn: candidateApi.listResumes });
  const [draft, setDraft] = useState<Profile | null>(null);
  const [skillInput, setSkillInput] = useState("");
  const primaryResume = resumes.find((resume) => resume.is_primary) ?? resumes[0];
  const extracted = primaryResume?.structured_data;
  const form = draft ?? profile ?? {};

  const mutation = useMutation({
    mutationFn: (payload: Profile) => candidateApi.updateProfile(payload as Record<string, unknown>),
    onSuccess: () => { setDraft(null); qc.invalidateQueries({ queryKey: ["candidate-profile"] }); toast.success("Profile updated!"); },
    onError: () => toast.error("Failed to update profile"),
  });

  const set = (key: keyof Profile, value: unknown) => setDraft((p) => ({ ...(p ?? profile ?? {}), [key]: value }));

  const addSkill = () => {
    const s = skillInput.trim();
    if (!s) return;
    const curr = form.skills ?? [];
    if (!curr.includes(s)) set("skills", [...curr, s]);
    setSkillInput("");
  };

  const removeSkill = (skill: string) => set("skills", (form.skills ?? []).filter((s) => s !== skill));

  if (isLoading) return <div style={{ maxWidth: 720, margin: "0 auto", padding: "2rem 1.5rem" }}>
    <div style={{ height: 400, background: "rgba(255,255,255,0.04)", borderRadius: "1.5rem", animation: "pulse 1.5s ease infinite" }} />
    <style>{`@keyframes pulse { 0%,100% { opacity: 0.6; } 50% { opacity: 0.3; } }`}</style>
  </div>;

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "2rem 1.5rem" }}>
      <div style={{ marginBottom: "2rem" }}>
        <h1 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.8rem", letterSpacing: "-0.03em", color: "#f0f0f0" }}>Profile</h1>
        <p style={{ fontSize: "0.82rem", color: "rgba(240,240,240,0.4)", fontWeight: 300 }}>Manage your candidate profile</p>
      </div>

      {/* Avatar placeholder */}
      <GlassCard style={{ padding: "1.75rem", marginBottom: "1.25rem", display: "flex", alignItems: "center", gap: "1.25rem" }}>
        <div style={{ width: 64, height: 64, borderRadius: "50%", background: "rgba(254,1,154,0.12)", border: "2px solid rgba(254,1,154,0.25)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <User size={26} color="#FE019A" strokeWidth={1} />
        </div>
        <div>
          <div style={{ fontSize: "1rem", color: "#f0f0f0", fontWeight: 300 }}>{form.fullName ?? "Your Name"}</div>
          <div style={{ fontSize: "0.78rem", color: "rgba(240,240,240,0.45)", marginTop: "0.125rem" }}>{form.headline ?? "Add a professional headline"}</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <span style={{ fontSize: "0.72rem", color: "rgba(240,240,240,0.4)" }}>Available</span>
          <button
            onClick={() => set("isAvailable", !form.isAvailable)}
            style={{
              width: 38,
              height: 20,
              borderRadius: "999px",
              background: form.isAvailable ? "#FE019A" : "rgba(255,255,255,0.12)",
              border: "none",
              cursor: "pointer",
              position: "relative",
              transition: "background 0.2s",
            }}
          >
            <div style={{
              width: 14,
              height: 14,
              borderRadius: "50%",
              background: "#fff",
              position: "absolute",
              top: 3,
              left: form.isAvailable ? 21 : 3,
              transition: "left 0.2s",
            }} />
          </button>
        </div>
      </GlassCard>

      <GlassCard style={{ padding: "1.75rem", marginBottom: "1.25rem", background: "linear-gradient(90deg, rgba(254,1,154,0.04), rgba(255,255,255,0.02))" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", marginBottom: "1rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <FileText size={16} color="#FE019A" />
            <h2 style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "0.9rem", color: "#f0f0f0" }}>Extracted primary resume profile</h2>
          </div>
          <span className="chip chip-pink">{primaryResume?.title ?? "No primary resume"}</span>
        </div>
        {extracted ? (
          <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: "1rem" }}>
            <div>
              <p style={{ fontSize: "0.86rem", color: "rgba(240,240,240,0.62)", fontWeight: 300, lineHeight: 1.65 }}>
                {extracted.summary ?? "No summary extracted yet."}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginTop: "1rem" }}>
                {(extracted.skills ?? []).slice(0, 14).map((skill) => <span key={skill} className="chip chip-neutral">{skill}</span>)}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              {(extracted.experience ?? []).slice(0, 2).map((item, index) => (
                <div key={index} style={{ border: "1px solid rgba(255,255,255,0.06)", background: "rgba(255,255,255,0.025)", borderRadius: "0.9rem", padding: "0.8rem" }}>
                  <div style={{ fontSize: "0.8rem", color: "#f0f0f0", fontWeight: 300 }}>{experienceTitle(item as Record<string, unknown>)}</div>
                  <div style={{ fontSize: "0.7rem", color: "#FE019A" }}>{experienceCompany(item as Record<string, unknown>)}</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={{ color: "rgba(240,240,240,0.42)", fontSize: "0.84rem", fontWeight: 300 }}>
            Upload and extract a resume to populate your profile automatically.
          </div>
        )}
      </GlassCard>

      <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(form); }}>
        <GlassCard style={{ padding: "1.75rem", marginBottom: "1.25rem" }}>
          <h2 style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "0.82rem", color: "rgba(240,240,240,0.5)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "1.25rem" }}>Basic Info</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.4)", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: "0.4rem" }}>Full Name</label>
              <input value={form.fullName ?? ""} onChange={(e) => set("fullName", e.target.value)} className="input-field" placeholder="Alex Johnson" />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.4)", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: "0.4rem" }}>Location</label>
              <input value={form.location ?? ""} onChange={(e) => set("location", e.target.value)} className="input-field" placeholder="New York, NY" />
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.4)", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: "0.4rem" }}>Headline</label>
              <input value={form.headline ?? ""} onChange={(e) => set("headline", e.target.value)} className="input-field" placeholder="Senior Backend Engineer · Python · AWS" />
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.4)", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: "0.4rem" }}>Bio</label>
              <textarea value={form.bio ?? ""} onChange={(e) => set("bio", e.target.value)} className="input-field" rows={3} placeholder="Brief professional bio…" style={{ resize: "vertical" }} />
            </div>
          </div>
        </GlassCard>

        <GlassCard style={{ padding: "1.75rem", marginBottom: "1.25rem" }}>
          <h2 style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "0.82rem", color: "rgba(240,240,240,0.5)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "1.25rem" }}>Skills</h2>
          <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.75rem" }}>
            <input value={skillInput} onChange={(e) => setSkillInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSkill())} className="input-field" placeholder="Add a skill (Enter to add)" style={{ flex: 1 }} />
            <button type="button" className="btn-ghost" onClick={addSkill} style={{ padding: "0.625rem 1rem", fontSize: "0.8rem" }}>Add</button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.375rem" }}>
            {(form.skills ?? []).map((skill) => (
              <span key={skill} className="chip chip-pink" style={{ cursor: "pointer" }} onClick={() => removeSkill(skill)}>
                {skill} ×
              </span>
            ))}
          </div>
        </GlassCard>

        <GlassCard style={{ padding: "1.75rem", marginBottom: "1.25rem" }}>
          <h2 style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "0.82rem", color: "rgba(240,240,240,0.5)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "1.25rem" }}>Preferences</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.4)", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: "0.4rem" }}>Employment Type</label>
              <select value={form.preferredEmploymentType ?? ""} onChange={(e) => set("preferredEmploymentType", e.target.value)} className="input-field">
                <option value="">Any</option>
                {employmentTypes.map((t) => <option key={t} value={t}>{t.replace("_", " ")}</option>)}
              </select>
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.4)", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: "0.4rem" }}>Seniority Level</label>
              <select value={form.preferredSeniority ?? ""} onChange={(e) => set("preferredSeniority", e.target.value)} className="input-field">
                <option value="">Any</option>
                {seniorityLevels.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.4)", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: "0.4rem" }}>Min Salary ($)</label>
              <input type="number" value={form.salaryExpectationMin ?? ""} onChange={(e) => set("salaryExpectationMin", Number(e.target.value))} className="input-field" placeholder="80000" />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.4)", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: "0.4rem" }}>Max Salary ($)</label>
              <input type="number" value={form.salaryExpectationMax ?? ""} onChange={(e) => set("salaryExpectationMax", Number(e.target.value))} className="input-field" placeholder="140000" />
            </div>
          </div>
        </GlassCard>

        <GlassCard style={{ padding: "1.75rem", marginBottom: "1.5rem" }}>
          <h2 style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "0.82rem", color: "rgba(240,240,240,0.5)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "1.25rem" }}>Links</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            <input value={form.linkedinUrl ?? ""} onChange={(e) => set("linkedinUrl", e.target.value)} className="input-field" placeholder="LinkedIn URL" />
            <input value={form.githubUrl ?? ""} onChange={(e) => set("githubUrl", e.target.value)} className="input-field" placeholder="GitHub URL" />
            <input value={form.portfolioUrl ?? ""} onChange={(e) => set("portfolioUrl", e.target.value)} className="input-field" placeholder="Portfolio / website URL" />
          </div>
        </GlassCard>

        <button type="submit" className="btn-primary" disabled={mutation.isPending} style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.75rem 2rem" }}>
          <Save size={14} />
          {mutation.isPending ? "Saving…" : "Save Profile"}
        </button>
      </form>
    </div>
  );
}

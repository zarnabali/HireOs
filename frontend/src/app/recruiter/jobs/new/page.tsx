"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { recruiterApi } from "@/lib/api/recruiter";
import { GlassCard } from "@/components/layout/GlassCard";
import { HireOSSelect } from "@/components/ui/hireos-select";
import { toast } from "sonner";
import { Save, Send } from "lucide-react";

interface JobForm {
  title: string;
  description: string;
  requirements: string;
  location: string;
  remoteType: string;
  employmentType: string;
  seniority: string;
  salaryMin: string;
  salaryMax: string;
  skills: string;
}

const remoteTypeOptions = [
  { value: "", label: "Select remote type" },
  { value: "onsite", label: "On-site" },
  { value: "hybrid", label: "Hybrid" },
  { value: "remote", label: "Remote" },
];

const employmentTypeOptions = [
  { value: "", label: "Select employment type" },
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "contract", label: "Contract" },
  { value: "internship", label: "Internship" },
];

const seniorityOptions = [
  { value: "", label: "Select seniority" },
  ...["intern", "junior", "mid", "senior", "lead", "principal"].map((seniority) => ({
    value: seniority,
    label: seniority.charAt(0).toUpperCase() + seniority.slice(1),
  })),
];

export default function NewJobPage() {
  const router = useRouter();
  const [form, setForm] = useState<JobForm>({
    title: "", description: "", requirements: "", location: "",
    remoteType: "", employmentType: "", seniority: "", salaryMin: "", salaryMax: "", skills: "",
  });

  const set = (key: keyof JobForm, value: string) => setForm((p) => ({ ...p, [key]: value }));

  const createMutation = useMutation({
    mutationFn: (status: "draft" | "open") =>
      recruiterApi.createJob({
        ...form,
        requirements: form.requirements ? form.requirements.split("\n").filter(Boolean) : [],
        skills: form.skills ? form.skills.split(",").map((s) => s.trim()).filter(Boolean) : [],
        salaryMin: form.salaryMin ? Number(form.salaryMin) : undefined,
        salaryMax: form.salaryMax ? Number(form.salaryMax) : undefined,
        status,
      }),
    onSuccess: (data) => {
      toast.success("Job created!");
      router.push(`/recruiter/jobs/${data?.id ?? ""}/applicants`);
    },
    onError: () => toast.error("Failed to create job"),
  });

  const label = (text: string) => (
    <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.5)", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "0.4rem" }}>
      {text}
    </label>
  );

  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "2rem 1.5rem" }}>
      <div style={{ marginBottom: "2rem" }}>
        <h1 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.8rem", letterSpacing: "-0.03em", color: "#f0f0f0" }}>Post a Job</h1>
        <p style={{ fontSize: "0.82rem", color: "rgba(240,240,240,0.4)", fontWeight: 300 }}>Create a new job listing</p>
      </div>

      <GlassCard style={{ padding: "2rem", marginBottom: "1.25rem" }}>
        <h2 style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "0.82rem", color: "rgba(240,240,240,0.5)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "1.25rem" }}>Basic Details</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div>
            {label("Job Title *")}
            <input value={form.title} onChange={(e) => set("title", e.target.value)} className="input-field" placeholder="Senior Backend Engineer" required />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1rem" }}>
            <div>
              {label("Location")}
              <input value={form.location} onChange={(e) => set("location", e.target.value)} className="input-field" placeholder="New York, NY" />
            </div>
            <div>
              {label("Remote Type")}
              <HireOSSelect
                value={form.remoteType}
                onChange={(value) => set("remoteType", value)}
                options={remoteTypeOptions}
                placeholder="Select remote type"
              />
            </div>
            <div>
              {label("Employment Type")}
              <HireOSSelect
                value={form.employmentType}
                onChange={(value) => set("employmentType", value)}
                options={employmentTypeOptions}
                placeholder="Select employment type"
              />
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1rem" }}>
            <div>
              {label("Seniority")}
              <HireOSSelect
                value={form.seniority}
                onChange={(value) => set("seniority", value)}
                options={seniorityOptions}
                placeholder="Select seniority"
              />
            </div>
            <div>
              {label("Min Salary ($)")}
              <input type="number" value={form.salaryMin} onChange={(e) => set("salaryMin", e.target.value)} className="input-field" placeholder="80000" />
            </div>
            <div>
              {label("Max Salary ($)")}
              <input type="number" value={form.salaryMax} onChange={(e) => set("salaryMax", e.target.value)} className="input-field" placeholder="140000" />
            </div>
          </div>
        </div>
      </GlassCard>

      <GlassCard style={{ padding: "2rem", marginBottom: "1.25rem" }}>
        <h2 style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "0.82rem", color: "rgba(240,240,240,0.5)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "1.25rem" }}>Description & Requirements</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div>
            {label("Job Description *")}
            <textarea value={form.description} onChange={(e) => set("description", e.target.value)} className="input-field" rows={6} placeholder="Describe the role, responsibilities, and what makes it exciting…" style={{ resize: "vertical" }} />
          </div>
          <div>
            {label("Requirements (one per line)")}
            <textarea value={form.requirements} onChange={(e) => set("requirements", e.target.value)} className="input-field" rows={4} placeholder={"5+ years of Python experience\nStrong system design skills\nExperience with AWS or GCP"} style={{ resize: "vertical" }} />
          </div>
          <div>
            {label("Required Skills (comma separated)")}
            <input value={form.skills} onChange={(e) => set("skills", e.target.value)} className="input-field" placeholder="Python, FastAPI, PostgreSQL, Docker" />
          </div>
        </div>
      </GlassCard>

      <div style={{ display: "flex", gap: "0.75rem" }}>
        <button
          className="btn-ghost"
          onClick={() => createMutation.mutate("draft")}
          disabled={createMutation.isPending || !form.title.trim()}
          style={{ padding: "0.75rem 1.5rem" }}
        >
          <Save size={14} />
          Save as Draft
        </button>
        <button
          className="btn-primary"
          onClick={() => createMutation.mutate("open")}
          disabled={createMutation.isPending || !form.title.trim() || !form.description.trim()}
          style={{ padding: "0.75rem 1.5rem" }}
        >
          <Send size={14} />
          {createMutation.isPending ? "Publishing…" : "Publish Job"}
        </button>
      </div>
    </div>
  );
}

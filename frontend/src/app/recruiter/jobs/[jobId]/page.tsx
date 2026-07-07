"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { recruiterApi } from "@/lib/api/recruiter";
import type { NormalizedJob } from "@/lib/api/normalizers";
import { GlassCard } from "@/components/layout/GlassCard";
import { HireOSSelect } from "@/components/ui/hireos-select";
import { toast } from "sonner";
import { BriefcaseBusiness, Save, Users } from "lucide-react";
import Link from "next/link";

type JobDraft = {
  title: string;
  department: string;
  location: string;
  remoteType: string;
  employmentType: string;
  seniority: string;
  minSalary: string;
  maxSalary: string;
  description: string;
  requiredSkills: string;
  niceToHaveSkills: string;
};

const remoteTypeOptions = [
  { value: "onsite", label: "Onsite" },
  { value: "hybrid", label: "Hybrid" },
  { value: "remote", label: "Remote" },
];

const employmentTypeOptions = [
  { value: "full_time", label: "Full time" },
  { value: "part_time", label: "Part time" },
  { value: "contract", label: "Contract" },
  { value: "internship", label: "Internship" },
];

const seniorityOptions = [
  { value: "intern", label: "Intern" },
  { value: "junior", label: "Junior" },
  { value: "mid", label: "Mid" },
  { value: "senior", label: "Senior" },
  { value: "lead", label: "Lead" },
  { value: "principal", label: "Principal" },
];

function draftFromJob(job?: NormalizedJob): JobDraft {
  return {
    title: job?.title ?? "",
    department: "",
    location: job?.location ?? "",
    remoteType: job?.remoteType ?? "hybrid",
    employmentType: job?.employmentType ?? "full_time",
    seniority: job?.seniority ?? "mid",
    minSalary: job?.salaryMin ? String(job.salaryMin) : "",
    maxSalary: job?.salaryMax ? String(job.salaryMax) : "",
    description: job?.description ?? "",
    requiredSkills: (job?.skills ?? []).join(", "),
    niceToHaveSkills: (job?.niceToHaveSkills ?? []).join(", "),
  };
}

function skillList(value: string) {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

export default function RecruiterJobEditPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<JobDraft | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["recruiter-jobs", "edit", jobId],
    queryFn: () => recruiterApi.listJobs({ limit: 100 }),
  });

  const job = useMemo(() => (data?.data ?? []).find((item: NormalizedJob) => item.id === jobId), [data?.data, jobId]);
  const form = draft ?? draftFromJob(job);

  const mutation = useMutation({
    mutationFn: () => recruiterApi.updateJob(jobId, {
      title: form.title,
      department: form.department || undefined,
      location: form.location || undefined,
      remoteType: form.remoteType,
      employmentType: form.employmentType,
      seniority: form.seniority || undefined,
      minSalary: form.minSalary ? Number(form.minSalary) : undefined,
      maxSalary: form.maxSalary ? Number(form.maxSalary) : undefined,
      description: form.description,
      requiredSkills: skillList(form.requiredSkills),
      niceToHaveSkills: skillList(form.niceToHaveSkills),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recruiter-jobs"] });
      toast.success("Job updated");
      router.push("/recruiter/jobs");
    },
    onError: () => toast.error("Failed to update job"),
  });

  const set = (key: keyof JobDraft, value: string) => setDraft((current) => ({ ...(current ?? form), [key]: value }));

  if (isLoading) {
    return <div className="mx-auto max-w-[900px] px-6 py-8"><div className="h-[420px] rounded-[1.5rem] bg-white/[0.04]" /></div>;
  }

  if (!job) {
    return (
      <div className="mx-auto max-w-[900px] px-6 py-8">
        <GlassCard style={{ padding: "3rem", textAlign: "center" }}>
          <p className="text-sm font-light text-white/40">Job not found in your recruiter workspace.</p>
          <Link href="/recruiter/jobs" className="btn-primary mt-5">Back to jobs</Link>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[980px] px-6 py-8">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#FE019A]/25 bg-[#FE019A]/10 px-3 py-1 text-[0.68rem] uppercase tracking-[0.12em] text-[#FE019A]">
            <BriefcaseBusiness size={12} />
            Job control
          </div>
          <h1 className="text-4xl font-light tracking-[-0.04em] text-white">Edit role</h1>
          <p className="mt-2 text-sm font-light text-white/45">Keep job requirements clean because AI scoring uses these fields.</p>
        </div>
        <Link href={`/recruiter/jobs/${jobId}/applicants`} className="btn-ghost">
          <Users size={14} />
          Applicants
        </Link>
      </div>

      <form onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }} className="space-y-5">
        <GlassCard style={{ padding: "1.5rem" }}>
          <div className="grid gap-4 md:grid-cols-2">
            <input value={form.title} onChange={(event) => set("title", event.target.value)} className="input-field md:col-span-2" placeholder="Job title" required />
            <input value={form.department} onChange={(event) => set("department", event.target.value)} className="input-field" placeholder="Department" />
            <input value={form.location} onChange={(event) => set("location", event.target.value)} className="input-field" placeholder="Location" />
            <HireOSSelect value={form.remoteType} onChange={(value) => set("remoteType", value)} options={remoteTypeOptions} />
            <HireOSSelect value={form.employmentType} onChange={(value) => set("employmentType", value)} options={employmentTypeOptions} />
            <HireOSSelect value={form.seniority} onChange={(value) => set("seniority", value)} options={seniorityOptions} />
            <div className="grid grid-cols-2 gap-3">
              <input value={form.minSalary} onChange={(event) => set("minSalary", event.target.value)} className="input-field" placeholder="Min salary" type="number" />
              <input value={form.maxSalary} onChange={(event) => set("maxSalary", event.target.value)} className="input-field" placeholder="Max salary" type="number" />
            </div>
            <textarea value={form.description} onChange={(event) => set("description", event.target.value)} className="input-field md:col-span-2" rows={8} placeholder="Job description" required />
            <input value={form.requiredSkills} onChange={(event) => set("requiredSkills", event.target.value)} className="input-field md:col-span-2" placeholder="Required skills, comma separated" />
            <input value={form.niceToHaveSkills} onChange={(event) => set("niceToHaveSkills", event.target.value)} className="input-field md:col-span-2" placeholder="Nice to have skills, comma separated" />
          </div>
        </GlassCard>
        <button className="btn-primary" disabled={mutation.isPending}>
          <Save size={14} />
          {mutation.isPending ? "Saving..." : "Save job"}
        </button>
      </form>
    </div>
  );
}

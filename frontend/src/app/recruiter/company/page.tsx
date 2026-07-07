"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { recruiterApi } from "@/lib/api/recruiter";
import type { NormalizedCompany } from "@/lib/api/normalizers";
import { GlassCard } from "@/components/layout/GlassCard";
import { HireOSSelect } from "@/components/ui/hireos-select";
import { toast } from "sonner";
import { Save, Building2 } from "lucide-react";

type Company = NormalizedCompany;

const companySizes = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"];
const industries = ["Technology", "Finance", "Healthcare", "Education", "E-commerce", "Media", "Consulting", "Manufacturing", "Other"];
const industryOptions = [
  { value: "", label: "Select industry" },
  ...industries.map((industry) => ({ value: industry, label: industry })),
];
const companySizeOptions = [
  { value: "", label: "Select company size" },
  ...companySizes.map((size) => ({ value: size, label: `${size} employees` })),
];

export default function RecruiterCompanyPage() {
  const qc = useQueryClient();
  const { data: companies = [], isLoading } = useQuery<Company[]>({ queryKey: ["recruiter-companies"], queryFn: recruiterApi.listCompanies });
  const company: Company | null = (companies as Company[])[0] ?? null;
  const [form, setForm] = useState<Omit<Company, "id">>({});

  useEffect(() => {
    if (company) setForm({ name: company.name, website: company.website, description: company.description, industry: company.industry, size: company.size, location: company.location });
  }, [company]);

  const mutation = useMutation({
    mutationFn: () => recruiterApi.updateCompany(company!.id, {
      name: form.name,
      website: form.website,
      description: form.description,
      industry: form.industry,
      sizeRange: form.size,
      location: form.location,
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["recruiter-companies"] }); toast.success("Company updated!"); },
    onError: () => toast.error("Failed to update company"),
  });

  const set = (key: keyof Omit<Company, "id">, value: string) => setForm((p) => ({ ...p, [key]: value }));

  const label = (text: string) => (
    <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.5)", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "0.4rem" }}>{text}</label>
  );

  if (isLoading) return <div style={{ maxWidth: 720, margin: "0 auto", padding: "2rem 1.5rem" }}>
    <div style={{ height: 400, background: "rgba(255,255,255,0.04)", borderRadius: "1.5rem", animation: "pulse 1.5s ease infinite" }} />
    <style>{`@keyframes pulse { 0%,100% { opacity: 0.6; } 50% { opacity: 0.3; } }`}</style>
  </div>;

  if (!company) return <div style={{ maxWidth: 720, margin: "0 auto", padding: "2rem 1.5rem" }}>
    <GlassCard style={{ padding: "3rem", textAlign: "center" }}>
      <p style={{ color: "rgba(240,240,240,0.4)", fontSize: "0.9rem" }}>No company found. Please contact support or register your company.</p>
    </GlassCard>
  </div>;

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "2rem 1.5rem" }}>
      <div style={{ marginBottom: "2rem" }}>
        <h1 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.8rem", letterSpacing: "-0.03em", color: "#f0f0f0" }}>Company</h1>
        <p style={{ fontSize: "0.82rem", color: "rgba(240,240,240,0.4)", fontWeight: 300 }}>Manage your company profile</p>
      </div>

      {/* Company card header */}
      <GlassCard style={{ padding: "1.75rem", marginBottom: "1.25rem", display: "flex", alignItems: "center", gap: "1.25rem" }}>
        <div style={{ width: 56, height: 56, borderRadius: "0.875rem", background: "rgba(254,1,154,0.1)", border: "1px solid rgba(254,1,154,0.2)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Building2 size={22} color="#FE019A" strokeWidth={1} />
        </div>
        <div>
          <div style={{ fontSize: "1rem", color: "#f0f0f0", fontWeight: 300 }}>{company.name ?? "Your Company"}</div>
          <div style={{ fontSize: "0.78rem", color: "rgba(240,240,240,0.45)", marginTop: "0.125rem" }}>{company.industry ?? "Industry"} · {company.size ? `${company.size} employees` : ""}</div>
        </div>
      </GlassCard>

      <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }}>
        <GlassCard style={{ padding: "1.75rem", marginBottom: "1.25rem" }}>
          <h2 style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "0.82rem", color: "rgba(240,240,240,0.5)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "1.25rem" }}>Company Info</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                {label("Company Name")}
                <input value={form.name ?? ""} onChange={(e) => set("name", e.target.value)} className="input-field" placeholder="Acme Inc." />
              </div>
              <div>
                {label("Location")}
                <input value={form.location ?? ""} onChange={(e) => set("location", e.target.value)} className="input-field" placeholder="San Francisco, CA" />
              </div>
              <div>
                {label("Industry")}
                <HireOSSelect
                  value={form.industry ?? ""}
                  onChange={(value) => set("industry", value)}
                  options={industryOptions}
                  placeholder="Select industry"
                />
              </div>
              <div>
                {label("Company Size")}
                <HireOSSelect
                  value={form.size ?? ""}
                  onChange={(value) => set("size", value)}
                  options={companySizeOptions}
                  placeholder="Select company size"
                />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                {label("Website")}
                <input value={form.website ?? ""} onChange={(e) => set("website", e.target.value)} className="input-field" placeholder="https://company.com" />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                {label("About the Company")}
                <textarea value={form.description ?? ""} onChange={(e) => set("description", e.target.value)} className="input-field" rows={4} placeholder="Describe what your company does, your mission, and culture…" style={{ resize: "vertical" }} />
              </div>
            </div>
          </div>
        </GlassCard>

        <button type="submit" className="btn-primary" disabled={mutation.isPending} style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.75rem 2rem" }}>
          <Save size={14} />
          {mutation.isPending ? "Saving…" : "Save Changes"}
        </button>
      </form>
    </div>
  );
}

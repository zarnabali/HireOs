"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/lib/stores/authStore";
import { toast } from "sonner";
import { GradientBackground } from "@/components/layout/GradientBackground";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { Suspense } from "react";

function SignupForm() {
  const searchParams = useSearchParams();
  const initialRole = (searchParams.get("role") as "candidate" | "recruiter") ?? "candidate";

  const [role, setRole] = useState<"candidate" | "recruiter">(initialRole);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const { register, isLoading } = useAuthStore();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    try {
      await register({ email, password, fullName, role, companyName: role === "recruiter" ? companyName : undefined });
      toast.success("Account created! Welcome to HireOS.");
      if (role === "recruiter") {
        router.push("/recruiter/dashboard");
      } else {
        router.push("/dashboard");
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? "Registration failed";
      toast.error(msg);
    }
  };

  return (
    <div style={{ minHeight: "100dvh", background: "#000", display: "flex", alignItems: "center", justifyContent: "center", padding: "1.5rem", position: "relative" }}>
      <GradientBackground />
      <div style={{ width: "100%", maxWidth: 460, position: "relative", zIndex: 10 }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <Link href="/">
            <span style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.4rem", letterSpacing: "0.08em", color: "#f0f0f0" }}>
              hire<span style={{ color: "#FE019A", fontStyle: "italic" }}>OS</span>
            </span>
          </Link>
        </div>

        <div className="glass-lg" style={{ padding: "2.5rem" }}>
          <h1 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.6rem", letterSpacing: "-0.03em", color: "#f0f0f0", marginBottom: "0.375rem" }}>
            Create account
          </h1>
          <p style={{ fontSize: "0.82rem", color: "rgba(240,240,240,0.45)", fontWeight: 300, marginBottom: "1.75rem" }}>
            Join HireOS and supercharge your hiring journey
          </p>

          {/* Role toggle */}
          <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.75rem", padding: "0.25rem", background: "rgba(255,255,255,0.04)", borderRadius: "999px", border: "1px solid rgba(255,255,255,0.07)" }}>
            {(["candidate", "recruiter"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                style={{
                  flex: 1,
                  padding: "0.5rem",
                  borderRadius: "999px",
                  border: "none",
                  cursor: "pointer",
                  fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif",
                  fontWeight: 300,
                  fontSize: "0.8rem",
                  transition: "all 0.2s",
                  background: role === r ? "#FE019A" : "transparent",
                  color: role === r ? "#000" : "rgba(240,240,240,0.5)",
                  letterSpacing: "0.02em",
                  textTransform: "capitalize",
                }}
              >
                {r === "candidate" ? "Job Seeker" : "Recruiter"}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.5)", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "0.5rem" }}>Full name</label>
              <input id="signup-name" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="input-field" placeholder="Alex Johnson" required />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.5)", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "0.5rem" }}>Email</label>
              <input id="signup-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" placeholder="you@example.com" required autoComplete="email" />
            </div>

            {role === "recruiter" && (
              <div>
                <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.5)", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "0.5rem" }}>Company name</label>
                <input id="signup-company" type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="input-field" placeholder="Acme Inc." required={role === "recruiter"} />
              </div>
            )}

            <div>
              <label style={{ display: "block", fontSize: "0.72rem", color: "rgba(240,240,240,0.5)", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "0.5rem" }}>Password</label>
              <div style={{ position: "relative" }}>
                <input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field"
                  placeholder="Min. 8 characters"
                  required
                  autoComplete="new-password"
                  style={{ paddingRight: "2.75rem" }}
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} style={{ position: "absolute", right: "0.875rem", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "rgba(240,240,240,0.35)", padding: 0, display: "flex" }}>
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <button id="signup-submit" type="submit" className="btn-primary" disabled={isLoading} style={{ width: "100%", marginTop: "0.5rem", justifyContent: "center" }}>
              {isLoading ? "Creating account…" : `Join as ${role === "candidate" ? "Job Seeker" : "Recruiter"}`}
              {!isLoading && <ArrowRight size={14} />}
            </button>
          </form>

          <div style={{ marginTop: "1.5rem", textAlign: "center" }}>
            <p style={{ fontSize: "0.8rem", color: "rgba(240,240,240,0.4)", fontWeight: 300 }}>
              Already have an account?{" "}
              <Link href="/login" style={{ color: "#FE019A", textDecoration: "none" }}>Sign in</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { GradientBackground } from "@/components/layout/GradientBackground";
import { GlassCard } from "@/components/layout/GlassCard";
import { ArrowRight, Sparkles, Target, BrainCircuit, Zap, Users, BarChart3, FileSearch } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

const candidateFeatures = [
  { icon: FileSearch, title: "AI Resume Analysis", desc: "Get an instant resume score, detect weak bullet points, and receive rewrite suggestions." },
  { icon: Target, title: "Smart Job Matching", desc: "Find jobs where you match ≥70% of requirements with semantic skill-to-role alignment." },
  { icon: BrainCircuit, title: "Mock Interviews", desc: "Practice with an AI interviewer that evaluates your answers in real-time across 7 dimensions." },
];

const recruiterFeatures = [
  { icon: Zap, title: "Bulk Resume Parsing", desc: "Upload 50–200 resumes and get structured candidate profiles in minutes, not hours." },
  { icon: BarChart3, title: "Explainable Scoring", desc: "Every score comes with matched skills, missing requirements, evidence, and concerns." },
  { icon: Users, title: "Candidate Ranking", desc: "Generate ranked shortlists of top 5, 10, or 20 candidates with interview kits." },
];

const steps = [
  { n: "01", title: "Create your profile", desc: "Sign up as a candidate or recruiter in under a minute." },
  { n: "02", title: "Upload your resume / post a job", desc: "Our AI extracts structured data immediately." },
  { n: "03", title: "Let AI do the work", desc: "Get matches, scores, suggestions, and interview kits — automatically." },
  { n: "04", title: "Make confident decisions", desc: "Hire smarter. Get hired faster. Every step is explainable." },
];

export default function LandingPage() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      // Hero text stagger
      gsap.from(".hero-line", {
        opacity: 0,
        y: 40,
        duration: 0.9,
        stagger: 0.15,
        ease: "power3.out",
        delay: 0.2,
      });
      gsap.from(".hero-sub", {
        opacity: 0,
        y: 20,
        duration: 0.7,
        ease: "power2.out",
        delay: 0.7,
      });
      gsap.from(".hero-ctas", {
        opacity: 0,
        y: 20,
        duration: 0.7,
        ease: "power2.out",
        delay: 0.95,
      });

      // Bento Grid reveal
      gsap.from(".bento-item", {
        scrollTrigger: { trigger: ".bento-grid", start: "top 80%" },
        opacity: 0,
        y: 50,
        scale: 0.95,
        stagger: 0.1,
        duration: 0.8,
        ease: "power3.out"
      });

      // Feature cards scroll reveal
      gsap.utils.toArray<HTMLElement>(".feature-card").forEach((card, i) => {
        gsap.from(card, {
          scrollTrigger: { trigger: card, start: "top 85%", toggleActions: "play none none none" },
          opacity: 0,
          y: 40,
          duration: 0.7,
          delay: (i % 3) * 0.07,
          ease: "power3.out",
        });
      });

      // Step items
      gsap.from(".step-item", {
        scrollTrigger: { trigger: ".step-item", start: "top 85%", toggleActions: "play none none none" },
        opacity: 0,
        x: -30,
        duration: 0.6,
        stagger: 0.1,
        ease: "power2.out",
      });
      
      // Infinite marquee
      gsap.to(".marquee-inner", {
        xPercent: -50,
        ease: "none",
        duration: 20,
        repeat: -1
      });

    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div ref={containerRef} style={{ minHeight: "100dvh", background: "#000", position: "relative", overflowX: "hidden" }}>
      <GradientBackground />

      {/* Abstract Glowing Orb for wow factor */}
      <div style={{ position: "absolute", top: "-5%", left: "50%", transform: "translateX(-50%)", width: "80vw", height: "80vw", maxWidth: 900, maxHeight: 900, background: "radial-gradient(circle, rgba(254,1,154,0.12) 0%, transparent 60%)", filter: "blur(60px)", pointerEvents: "none", zIndex: 0 }} />

      {/* ── Landing Nav ─────────────────────────────────────── */}
      <header
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 50,
          background: "rgba(0,0,0,0.4)",
          backdropFilter: "blur(20px)",
          borderBottom: "1px solid rgba(255,255,255,0.05)",
        }}
      >
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 1.5rem", height: 60, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.2rem", letterSpacing: "0.1em", color: "#f0f0f0" }}>
            hire<span style={{ color: "#FE019A", fontStyle: "italic" }}>OS</span>
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Link href="/login" className="btn-ghost" style={{ padding: "0.45rem 1.2rem", fontSize: "0.85rem" }}>Log in</Link>
            <Link href="/signup" className="btn-primary" style={{ padding: "0.45rem 1.5rem", fontSize: "0.85rem", boxShadow: "0 0 20px rgba(254,1,154,0.3)" }}>Get started</Link>
          </div>
        </div>
      </header>

      {/* ── Hero (Restored & Enhanced) ──────────────────────── */}
      <main style={{ position: "relative", zIndex: 1 }}>
        <section
          style={{
            minHeight: "100dvh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            padding: "8rem 1.5rem 4rem",
            position: "relative",
          }}
        >
          {/* Eyebrow */}
          <div className="hero-line" style={{ marginBottom: "1.5rem" }}>
            <span
              className="chip chip-pink"
              style={{ fontSize: "0.75rem", letterSpacing: "0.1em", padding: "0.5rem 1rem", border: "1px solid rgba(254,1,154,0.3)", boxShadow: "0 0 20px rgba(254,1,154,0.2)" }}
            >
              <Sparkles size={12} style={{ marginRight: "0.5rem" }} />
              AI-powered hiring for everyone
            </span>
          </div>

          {/* Headline */}
          <h1
            className="hero-line"
            style={{
              fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif",
              fontWeight: 300,
              fontSize: "clamp(3rem, 8vw, 6rem)",
              letterSpacing: "-0.04em",
              lineHeight: 1.05,
              color: "#f0f0f0",
              maxWidth: 900,
              marginBottom: "0.25rem",
            }}
          >
            Hire smarter.
          </h1>
          <h1
            className="hero-line"
            style={{
              fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif",
              fontWeight: 300,
              fontStyle: "italic",
              fontSize: "clamp(3rem, 8vw, 6rem)",
              letterSpacing: "-0.04em",
              lineHeight: 1.05,
              background: "linear-gradient(135deg, #FE019A 0%, #ff6fd8 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              marginBottom: "2rem",
            }}
          >
            Get hired faster.
          </h1>

          <p
            className="hero-sub"
            style={{
              fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif",
              fontWeight: 300,
              fontSize: "clamp(1.1rem, 2vw, 1.4rem)",
              color: "rgba(240,240,240,0.6)",
              maxWidth: 600,
              lineHeight: 1.7,
              marginBottom: "3rem",
            }}
          >
            HireOS combines AI resume coaching, semantic job matching, and explainable candidate scoring in one unified platform.
          </p>

          {/* CTAs */}
          <div className="hero-ctas" style={{ display: "flex", gap: "1rem", flexWrap: "wrap", justifyContent: "center" }}>
            <Link href="/signup?role=candidate" className="btn-primary" style={{ fontSize: "1rem", padding: "1rem 2.5rem", borderRadius: "999px", boxShadow: "0 0 30px rgba(254,1,154,0.4)" }}>
              Find jobs with AI
              <ArrowRight size={16} style={{ marginLeft: "0.5rem" }} />
            </Link>
            <Link href="/signup?role=recruiter" className="btn-ghost" style={{ fontSize: "1rem", padding: "1rem 2.5rem", borderRadius: "999px", background: "rgba(255,255,255,0.03)" }}>
              Post a job
            </Link>
          </div>

          {/* Stats row */}
          <div
            className="hero-ctas"
            style={{
              display: "flex",
              gap: "4rem",
              marginTop: "5rem",
              paddingTop: "3rem",
              borderTop: "1px solid rgba(255,255,255,0.06)",
              flexWrap: "wrap",
              justifyContent: "center",
            }}
          >
            {[
              { value: "10k+", label: "Candidates" },
              { value: "500+", label: "Companies" },
              { value: "98%", label: "Match accuracy" },
            ].map((stat) => (
              <div key={stat.label} style={{ textAlign: "center" }}>
                <div style={{ fontSize: "2.5rem", fontWeight: 300, color: "#FE019A", letterSpacing: "-0.03em" }}>{stat.value}</div>
                <div style={{ fontSize: "0.8rem", color: "rgba(240,240,240,0.4)", textTransform: "uppercase", letterSpacing: "0.1em" }}>{stat.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Marquee ────────────────────────────────────────── */}
        <section style={{ padding: "2rem 0", borderTop: "1px solid rgba(255,255,255,0.03)", borderBottom: "1px solid rgba(255,255,255,0.03)", background: "rgba(255,255,255,0.01)", overflow: "hidden", display: "flex" }}>
          <div className="marquee-inner" style={{ display: "flex", whiteSpace: "nowrap", gap: "4rem", paddingRight: "4rem" }}>
            {[...Array(2)].map((_, i) => (
              <div key={i} style={{ display: "flex", gap: "4rem", alignItems: "center" }}>
                <span style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "1.5rem", color: "rgba(240,240,240,0.2)", textTransform: "uppercase", letterSpacing: "0.2em" }}>Semantic Search</span>
                <Sparkles size={20} color="#FE019A" style={{ opacity: 0.5 }} />
                <span style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "1.5rem", color: "rgba(240,240,240,0.2)", textTransform: "uppercase", letterSpacing: "0.2em" }}>Instant Parsing</span>
                <Sparkles size={20} color="#FE019A" style={{ opacity: 0.5 }} />
                <span style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "1.5rem", color: "rgba(240,240,240,0.2)", textTransform: "uppercase", letterSpacing: "0.2em" }}>Explainable AI</span>
                <Sparkles size={20} color="#FE019A" style={{ opacity: 0.5 }} />
                <span style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "1.5rem", color: "rgba(240,240,240,0.2)", textTransform: "uppercase", letterSpacing: "0.2em" }}>AI Career Coach</span>
                <Sparkles size={20} color="#FE019A" style={{ opacity: 0.5 }} />
              </div>
            ))}
          </div>
        </section>

        {/* ── Bento Grid Showcase ─────────────────────────────── */}
        <section style={{ padding: "8rem 1.5rem", maxWidth: 1400, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "5rem" }}>
            <h2 style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "clamp(2rem, 5vw, 4rem)", letterSpacing: "-0.03em", color: "#f0f0f0", marginBottom: "1rem" }}>
              Designed for the <em style={{ color: "#FE019A" }}>future.</em>
            </h2>
            <p style={{ color: "rgba(240,240,240,0.5)", fontSize: "1.2rem", fontWeight: 300, maxWidth: 600, margin: "0 auto" }}>
              Powerful AI tools packaged in a beautiful, seamless interface.
            </p>
          </div>

          <div className="bento-grid" style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: "1.5rem", gridAutoRows: "minmax(250px, auto)" }}>
            <GlassCard className="bento-item" style={{ gridColumn: "span 8", padding: "3rem", position: "relative", overflow: "hidden", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div style={{ position: "absolute", top: -50, right: -50, width: 300, height: 300, background: "radial-gradient(circle, rgba(254,1,154,0.15) 0%, transparent 70%)", filter: "blur(40px)" }} />
              <div>
                <div className="chip chip-pink" style={{ marginBottom: "1.5rem" }}><BrainCircuit size={12} /> AI Coach</div>
                <h3 style={{ fontSize: "2.5rem", fontWeight: 300, letterSpacing: "-0.03em", color: "#f0f0f0", marginBottom: "1rem" }}>Your personal<br/>career strategist.</h3>
                <p style={{ color: "rgba(240,240,240,0.5)", fontSize: "1.1rem", maxWidth: 400 }}>Get instant resume feedback, practice mock interviews, and ask for career advice 24/7.</p>
              </div>
            </GlassCard>

            <GlassCard className="bento-item" style={{ gridColumn: "span 4", padding: "3rem", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "linear-gradient(145deg, rgba(255,255,255,0.03) 0%, transparent 100%)" }}>
              <Zap size={32} color="#FE019A" style={{ marginBottom: "2rem" }} />
              <div>
                <h3 style={{ fontSize: "1.8rem", fontWeight: 300, letterSpacing: "-0.03em", color: "#f0f0f0", marginBottom: "0.5rem" }}>Instant Parsing</h3>
                <p style={{ color: "rgba(240,240,240,0.5)", fontSize: "1rem" }}>Upload hundreds of PDFs. Our AI extracts structured data flawlessly in seconds.</p>
              </div>
            </GlassCard>
          </div>
        </section>

        {/* ── For candidates ───────────────────────────────── */}
        <section style={{ padding: "5rem 1.5rem", maxWidth: 1200, margin: "0 auto" }}>
          <div style={{ marginBottom: "4rem", textAlign: "center" }}>
            <div className="chip chip-pink" style={{ marginBottom: "1rem", display: "inline-flex", fontSize: "0.75rem", letterSpacing: "0.1em", textTransform: "uppercase" }}>
              For candidates
            </div>
            <h2 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "clamp(2.2rem, 5vw, 3.5rem)", letterSpacing: "-0.03em", color: "#f0f0f0", marginBottom: "1rem" }}>
              Your AI career <em>co-pilot</em>
            </h2>
            <p style={{ color: "rgba(240,240,240,0.5)", fontSize: "1.2rem", fontWeight: 300, maxWidth: 500, margin: "0 auto", lineHeight: 1.7 }}>
              From resume to offer letter — let AI guide every step.
            </p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
            {candidateFeatures.map(({ icon: Icon, title, desc }) => (
              <GlassCard
                key={title}
                className="feature-card"
                variant="sm"
                style={{
                  padding: "2.5rem",
                  transition: "all 0.3s",
                }}
              >
                <div style={{ width: 48, height: 48, borderRadius: "1rem", background: "rgba(254,1,154,0.12)", border: "1px solid rgba(254,1,154,0.2)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "1.5rem" }}>
                  <Icon size={20} color="#FE019A" strokeWidth={1.5} />
                </div>
                <h3 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.3rem", color: "#f0f0f0", marginBottom: "0.75rem", letterSpacing: "-0.02em" }}>{title}</h3>
                <p style={{ fontSize: "0.95rem", color: "rgba(240,240,240,0.5)", fontWeight: 300, lineHeight: 1.6 }}>{desc}</p>
              </GlassCard>
            ))}
          </div>
        </section>

        {/* ── For recruiters ───────────────────────────────── */}
        <section style={{ padding: "4rem 1.5rem 6rem", maxWidth: 1200, margin: "0 auto" }}>
          <div style={{ marginBottom: "4rem", textAlign: "center" }}>
            <div className="chip chip-neutral" style={{ marginBottom: "1rem", display: "inline-flex", fontSize: "0.75rem", letterSpacing: "0.1em", textTransform: "uppercase" }}>
              For recruiters
            </div>
            <h2 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "clamp(2.2rem, 5vw, 3.5rem)", letterSpacing: "-0.03em", color: "#f0f0f0", marginBottom: "1rem" }}>
              AI that <em>works for you</em>
            </h2>
            <p style={{ color: "rgba(240,240,240,0.5)", fontSize: "1.2rem", fontWeight: 300, maxWidth: 500, margin: "0 auto", lineHeight: 1.7 }}>
              Screen 200 resumes in the time it takes to read 5.
            </p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
            {recruiterFeatures.map(({ icon: Icon, title, desc }) => (
              <GlassCard
                key={title}
                className="feature-card"
                variant="sm"
                style={{
                  padding: "2.5rem",
                  transition: "all 0.3s",
                }}
              >
                <div style={{ width: 48, height: 48, borderRadius: "1rem", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "1.5rem" }}>
                  <Icon size={20} color="rgba(240,240,240,0.8)" strokeWidth={1.5} />
                </div>
                <h3 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.3rem", color: "#f0f0f0", marginBottom: "0.75rem", letterSpacing: "-0.02em" }}>{title}</h3>
                <p style={{ fontSize: "0.95rem", color: "rgba(240,240,240,0.5)", fontWeight: 300, lineHeight: 1.6 }}>{desc}</p>
              </GlassCard>
            ))}
          </div>
        </section>

        {/* ── How it works ─────────────────────────────────── */}
        <section style={{ padding: "6rem 1.5rem 8rem", maxWidth: 800, margin: "0 auto" }}>
          <div style={{ marginBottom: "5rem", textAlign: "center" }}>
            <h2 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "clamp(2.5rem, 5vw, 4rem)", letterSpacing: "-0.03em", color: "#f0f0f0" }}>
              How it works
            </h2>
          </div>
          <div style={{ position: "relative" }}>
            {/* Connecting line */}
            <div style={{ position: "absolute", left: 24, top: 20, bottom: 20, width: 2, background: "linear-gradient(to bottom, #FE019A, rgba(254,1,154,0.1))", zIndex: 0 }} />
            <div style={{ display: "flex", flexDirection: "column", gap: "2.5rem" }}>
              {steps.map(({ n, title, desc }) => (
                <div key={n} className="step-item" style={{ display: "flex", gap: "2rem", alignItems: "flex-start", position: "relative", zIndex: 1 }}>
                  <div style={{
                    width: 50,
                    height: 50,
                    borderRadius: "50%",
                    background: "rgba(254,1,154,0.15)",
                    border: "1px solid rgba(254,1,154,0.4)",
                    boxShadow: "0 0 20px rgba(254,1,154,0.2)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    fontSize: "0.85rem",
                    color: "#FE019A",
                    letterSpacing: "0.08em",
                    fontWeight: 500,
                  }}>
                    {n}
                  </div>
                  <GlassCard variant="sm" className="flex-1" style={{ padding: "2rem 2.5rem" }}>
                    <h3 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "1.2rem", color: "#f0f0f0", marginBottom: "0.5rem" }}>{title}</h3>
                    <p style={{ fontSize: "1rem", color: "rgba(240,240,240,0.5)", fontWeight: 300, lineHeight: 1.6 }}>{desc}</p>
                  </GlassCard>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA section ──────────────────────────────────── */}
        <section style={{ padding: "4rem 1.5rem 8rem", textAlign: "center", position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: "100%", height: "100%", background: "radial-gradient(circle, rgba(254,1,154,0.08) 0%, transparent 60%)", pointerEvents: "none" }} />
          <GlassCard variant="lg" style={{ maxWidth: 800, margin: "0 auto", padding: "4rem 2rem", background: "rgba(254,1,154,0.04)", borderColor: "rgba(254,1,154,0.15)" }}>
            <h2 style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 300, fontSize: "clamp(2rem, 5vw, 3rem)", letterSpacing: "-0.03em", color: "#f0f0f0", marginBottom: "1.5rem" }}>
              Ready to experience<br />
              <em style={{ color: "#FE019A" }}>intelligent hiring?</em>
            </h2>
            <p style={{ color: "rgba(240,240,240,0.5)", fontWeight: 300, fontSize: "1.1rem", marginBottom: "2.5rem", lineHeight: 1.7 }}>
              Join thousands of candidates and companies already using HireOS.
            </p>
            <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}>
              <Link href="/signup?role=candidate" className="btn-primary" style={{ padding: "1rem 2.5rem", fontSize: "1rem", borderRadius: "999px" }}>
                Join as Candidate <ArrowRight size={16} style={{ marginLeft: "0.5rem" }} />
              </Link>
              <Link href="/signup?role=recruiter" className="btn-ghost" style={{ padding: "1rem 2.5rem", fontSize: "1rem", borderRadius: "999px" }}>
                Post a Job
              </Link>
            </div>
          </GlassCard>
        </section>

        {/* Footer */}
        <footer style={{ padding: "3rem 1.5rem", borderTop: "1px solid rgba(255,255,255,0.05)", display: "flex", flexDirection: "column", alignItems: "center", gap: "1rem" }}>
          <span style={{ fontFamily: "Helvetica Neue", fontWeight: 300, fontSize: "1.2rem", letterSpacing: "0.1em", color: "rgba(240,240,240,0.4)" }}>
            hire<span style={{ color: "rgba(254,1,154,0.5)", fontStyle: "italic" }}>OS</span>
          </span>
          <p style={{ fontSize: "0.8rem", color: "rgba(240,240,240,0.25)", fontWeight: 300, letterSpacing: "0.04em" }}>
            © 2026 HireOS Inc. Built with Agentic AI.
          </p>
        </footer>
      </main>

      <style>{`
        @media (max-width: 900px) {
          .bento-item { grid-column: span 12 !important; }
        }
      `}</style>
    </div>
  );
}

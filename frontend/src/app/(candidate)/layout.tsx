"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/stores/authStore";
import { TopNav } from "@/components/layout/TopNav";
import { GradientBackground } from "@/components/layout/GradientBackground";

export default function CandidateLayout({ children }: { children: React.ReactNode }) {
  const { user, isInitialized } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!isInitialized) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (user.role === "recruiter") {
      router.replace("/recruiter/dashboard");
    }
  }, [user, isInitialized, router]);

  if (!isInitialized || !user) return null;

  return (
    <div style={{ minHeight: "100dvh", background: "#000", position: "relative" }}>
      <GradientBackground />
      <TopNav variant="candidate" />
      <main style={{ paddingTop: "3.5rem", position: "relative", zIndex: 1 }}>
        {children}
      </main>
    </div>
  );
}

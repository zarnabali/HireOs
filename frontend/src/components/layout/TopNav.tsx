"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/stores/authStore";
import { toast } from "sonner";
import {
  LayoutDashboard,
  Briefcase,
  FileText,
  Send,
  Bookmark,
  Bot,
  Mic,
  ListChecks,
  LogOut,
  User,
  ChevronDown,
  ScanText,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const candidateLinks = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/resumes", label: "Resumes", icon: FileText },
  { href: "/document-extraction", label: "Extractor", icon: ScanText },
  { href: "/applications", label: "Applications", icon: Send },
  { href: "/saved-jobs", label: "Saved", icon: Bookmark },
  { href: "/ai-coach", label: "AI Coach", icon: Bot },
  { href: "/mock-interview", label: "Interview", icon: Mic },
];

const recruiterLinks = [
  { href: "/recruiter/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/recruiter/jobs", label: "Jobs", icon: Briefcase },
  { href: "/recruiter/candidates", label: "Candidates", icon: User },
  { href: "/recruiter/shortlist", label: "Shortlist", icon: ListChecks },
  { href: "/recruiter/interviews", label: "Interviews", icon: Mic },
  { href: "/recruiter/company", label: "Company", icon: Briefcase },
  { href: "/recruiter/ai-recruiter", label: "AI Recruiter", icon: Bot },
];

interface TopNavProps {
  variant: "candidate" | "recruiter";
}

export function TopNav({ variant }: TopNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();

  const links = variant === "candidate" ? candidateLinks : recruiterLinks;

  const handleLogout = async () => {
    await logout();
    toast.success("Signed out successfully");
    router.push("/login");
  };

  const initials = user?.fullName
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() ?? "U";

  return (
    <header
      className="fixed top-0 left-0 right-0 z-50"
      style={{
        background: "rgba(0,0,0,0.7)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        borderBottom: "1px solid rgba(255,255,255,0.06)",
      }}
    >
      <div className="max-w-[1400px] mx-auto px-6 h-14 flex items-center justify-between gap-8">
        {/* Logo */}
        <Link href={variant === "candidate" ? "/dashboard" : "/recruiter/dashboard"} className="flex-shrink-0">
          <span
            style={{
              fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif",
              fontWeight: 300,
              fontSize: "1.1rem",
              letterSpacing: "0.08em",
              color: "#f0f0f0",
            }}
          >
            hire<span style={{ color: "#FE019A", fontStyle: "italic" }}>OS</span>
          </span>
        </Link>

        {/* Nav links */}
        <nav className="flex items-center gap-1 overflow-x-auto">
          {links.map(({ href, label, icon: Icon }) => {
            const isActive = pathname === href || pathname.startsWith(href + "/");
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "nav-link flex items-center gap-1.5 whitespace-nowrap",
                  isActive && "active"
                )}
                style={isActive ? { background: "rgba(254,1,154,0.1)" } : {}}
              >
                <Icon size={13} strokeWidth={1.5} />
                {label}
              </Link>
            );
          })}
        </nav>

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger
            className="flex items-center gap-2 cursor-pointer"
            style={{ background: "none", border: "none", outline: "none" }}
          >
            {/* Avatar */}
            <div
              className="flex items-center justify-center rounded-full text-xs font-medium"
              style={{
                width: 30,
                height: 30,
                background: "rgba(254,1,154,0.2)",
                border: "1px solid rgba(254,1,154,0.4)",
                color: "#FE019A",
                fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif",
              }}
            >
              {initials}
            </div>
            <ChevronDown size={12} style={{ color: "rgba(240,240,240,0.4)" }} />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-48"
            style={{
              background: "rgba(10,10,10,0.95)",
              backdropFilter: "blur(20px)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: "0.875rem",
            }}
          >
            <div className="px-3 py-2">
              <p style={{ fontSize: "0.75rem", color: "rgba(240,240,240,0.9)", fontWeight: 300 }}>
                {user?.fullName ?? user?.email}
              </p>
              <p style={{ fontSize: "0.65rem", color: "rgba(240,240,240,0.4)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                {user?.role}
              </p>
            </div>
            <DropdownMenuSeparator style={{ borderColor: "rgba(255,255,255,0.06)" }} />
            <DropdownMenuItem
              className="cursor-pointer"
              style={{ color: "rgba(240,240,240,0.7)", fontSize: "0.8rem" }}
              onClick={() => router.push(variant === "candidate" ? "/profile" : "/recruiter/company")}
            >
              <span className="flex items-center">
                <User size={13} className="mr-2" />
                Profile
              </span>
            </DropdownMenuItem>
            <DropdownMenuSeparator style={{ borderColor: "rgba(255,255,255,0.06)" }} />
            <DropdownMenuItem
              className="cursor-pointer"
              style={{ color: "#FE019A", fontSize: "0.8rem" }}
              onClick={handleLogout}
            >
              <LogOut size={13} className="mr-2" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

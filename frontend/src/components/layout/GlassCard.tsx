import { cn } from "@/lib/utils";
import type { ReactNode, HTMLAttributes } from "react";

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  variant?: "sm" | "default" | "lg";
  glow?: boolean;
  hover?: boolean;
}

export function GlassCard({
  children,
  variant = "default",
  glow = false,
  hover = false,
  className,
  ...props
}: GlassCardProps) {
  return (
    <div
      className={cn(
        variant === "sm" ? "glass-sm" : variant === "lg" ? "glass-lg" : "glass",
        glow && "glow-pink",
        hover && "transition-all-smooth cursor-pointer",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

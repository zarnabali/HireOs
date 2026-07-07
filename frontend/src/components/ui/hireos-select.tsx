"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type HireOSSelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

type HireOSSelectProps = {
  value: string;
  options: HireOSSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
};

export function HireOSSelect({
  value,
  options,
  onChange,
  placeholder = "Select",
  disabled = false,
  className,
  triggerClassName,
  menuClassName,
}: HireOSSelectProps) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((option) => option.value === value);

  const updateRect = () => {
    const nextRect = triggerRef.current?.getBoundingClientRect();
    if (nextRect) setRect(nextRect);
  };

  useLayoutEffect(() => {
    if (open) updateRect();
  }, [open, value]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    window.addEventListener("resize", updateRect);
    window.addEventListener("scroll", updateRect, true);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("resize", updateRect);
      window.removeEventListener("scroll", updateRect, true);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const choose = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
  };

  return (
    <div className={cn("relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((current) => !current);
        }}
        className={cn(
          "input-field flex min-h-[2.75rem] items-center justify-between gap-3 text-left",
          "disabled:cursor-not-allowed disabled:opacity-45",
          triggerClassName
        )}
      >
        <span className={cn("min-w-0 truncate", selected ? "text-white" : "text-white/35")}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown
          size={15}
          className={cn("shrink-0 text-white/45 transition-transform", open && "rotate-180 text-[#FE019A]")}
        />
      </button>

      {open && rect && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              role="listbox"
              className={cn(
                "fixed z-[100] max-h-72 overflow-auto rounded-2xl border border-white/[0.1]",
                "bg-[#07070a]/95 p-1.5 text-sm text-white shadow-[0_24px_80px_rgba(0,0,0,0.72)]",
                "backdrop-blur-2xl",
                menuClassName
              )}
              style={{
                top: rect.bottom + 8,
                left: rect.left,
                width: rect.width,
              }}
            >
              {options.length === 0 ? (
                <div className="px-3 py-2 text-white/35">No options</div>
              ) : (
                options.map((option) => {
                  const active = option.value === value;
                  return (
                    <button
                      key={`${option.value}-${option.label}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      disabled={option.disabled}
                      onClick={() => choose(option.value)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left",
                        "font-light text-white/76 transition-colors hover:bg-[#FE019A]/14 hover:text-white",
                        "disabled:cursor-not-allowed disabled:text-white/25",
                        active && "bg-[#FE019A]/18 text-[#FE019A]"
                      )}
                    >
                      <span className="min-w-0 truncate">{option.label}</span>
                      {active && <Check size={14} className="shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

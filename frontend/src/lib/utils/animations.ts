"use client";
import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

/** Fade in + slide up for a list of elements */
export function useStaggerIn(
  containerRef: React.RefObject<HTMLElement | null>,
  selector: string,
  options?: { delay?: number; stagger?: number; y?: number }
) {
  useEffect(() => {
    if (!containerRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from(selector, {
        opacity: 0,
        y: options?.y ?? 24,
        duration: 0.6,
        ease: "power2.out",
        stagger: options?.stagger ?? 0.08,
        delay: options?.delay ?? 0.1,
        clearProps: "all",
      });
    }, containerRef);
    return () => ctx.revert();
  }, [containerRef, selector, options?.delay, options?.stagger, options?.y]);
}

/** Fade + scale in on mount */
export function useFadeIn(
  ref: React.RefObject<HTMLElement | null>,
  options?: { delay?: number; duration?: number }
) {
  useEffect(() => {
    if (!ref.current) return;
    gsap.fromTo(
      ref.current,
      { opacity: 0, y: 20 },
      {
        opacity: 1,
        y: 0,
        duration: options?.duration ?? 0.7,
        ease: "power3.out",
        delay: options?.delay ?? 0,
        clearProps: "all",
      }
    );
  }, [ref, options?.delay, options?.duration]);
}

/** Scroll-triggered reveal */
export function useScrollReveal(
  containerRef: React.RefObject<HTMLElement | null>,
  selector: string
) {
  useEffect(() => {
    if (!containerRef.current) return;
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>(selector).forEach((el) => {
        gsap.from(el, {
          scrollTrigger: {
            trigger: el,
            start: "top 88%",
            toggleActions: "play none none none",
          },
          opacity: 0,
          y: 32,
          duration: 0.7,
          ease: "power3.out",
          clearProps: "all",
        });
      });
    }, containerRef);
    return () => ctx.revert();
  }, [containerRef, selector]);
}

/** Number counter animation */
export function animateCounter(
  element: HTMLElement,
  from: number,
  to: number,
  duration = 1.2
) {
  const obj = { value: from };
  gsap.to(obj, {
    value: to,
    duration,
    ease: "power2.out",
    onUpdate: () => {
      element.textContent = Math.round(obj.value).toString();
    },
  });
}

/** Magnetic button effect */
export function addMagneticEffect(el: HTMLElement, strength = 0.3) {
  const handleMove = (e: MouseEvent) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = (e.clientX - cx) * strength;
    const dy = (e.clientY - cy) * strength;
    gsap.to(el, { x: dx, y: dy, duration: 0.4, ease: "power2.out" });
  };
  const handleLeave = () => {
    gsap.to(el, { x: 0, y: 0, duration: 0.5, ease: "elastic.out(1, 0.5)" });
  };
  el.addEventListener("mousemove", handleMove);
  el.addEventListener("mouseleave", handleLeave);
  return () => {
    el.removeEventListener("mousemove", handleMove);
    el.removeEventListener("mouseleave", handleLeave);
  };
}

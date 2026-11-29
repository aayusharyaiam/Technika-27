"use client";

import { useEffect, useRef } from "react";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { useMagic } from "./experience";

export function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { enabled, ready } = useMagic();

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const ctx = gsap.context(() => {
      if (!enabled) {
        gsap.set(element, { opacity: 1, clearProps: "transform,filter" });
        return;
      }
      if (!ready) return;
      const children = element.querySelectorAll(
        ".sponsor-card, .house-card, .academy-card, .memory-card, .about-features > span, .campus-points > span",
      );
      const reveal = gsap.timeline({
        paused: true,
        defaults: { ease: "power3.out" },
      });
      reveal.fromTo(
        element,
        { opacity: 0, y: 58, filter: "blur(5px)" },
        {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          duration: 1.6,
          delay,
          onComplete: () => {
            gsap.set(element, { clearProps: "filter,transform" });
          },
        },
      );
      if (children.length) {
        reveal.fromTo(
          children,
          { opacity: 0, y: 28, scale: 0.94 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 1.2,
            stagger: 0.18,
            clearProps: "transform",
          },
          0.22,
        );
      }
      ScrollTrigger.create({
        trigger: element,
        start: "top 90%",
        once: true,
        onEnter: () => {
          reveal.play();
        },
      });
    }, element);
    return () => ctx.revert();
  }, [enabled, ready, delay]);

  return (
    <div ref={ref} className={className} data-reveal>
      {children}
    </div>
  );
}

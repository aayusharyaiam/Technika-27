"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { useMagic } from "./experience";

export function MagicInteractions() {
  const pathname = usePathname();
  const { enabled, ready } = useMagic();

  useEffect(() => {
    if (!enabled || !ready) return;
    const cleanup: (() => void)[] = [];
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".scroll-progress",
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: "none",
          scrollTrigger: { start: 0, end: "max", scrub: 0.3 },
        },
      );
      // Distinct scroll speeds give the story section and Great Hall their own depth.
      gsap.utils
        .toArray<HTMLElement>(
          ".about-crest, .campus-art > img, .delegate-emblem, .owl-moon",
        )
        .forEach((element) => {
          gsap.fromTo(
            element,
            {
              y: 28,
              rotation: element.classList.contains("about-crest") ? -7 : 0,
            },
            {
              y: -28,
              rotation: element.classList.contains("about-crest") ? 7 : 0,
              ease: "none",
              scrollTrigger: {
                trigger: element.parentElement,
                start: "top bottom",
                end: "bottom top",
                scrub: 1.4,
              },
            },
          );
        });
      if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches)
        return;
      const hero = document.querySelector<HTMLElement>(".hero");
      const heroLayer = hero?.querySelector<HTMLElement>(".hero-tilt-layer");
      if (hero && heroLayer) {
        const rotateX = gsap.quickTo(heroLayer, "rotationX", {
          duration: 0.8,
          ease: "power3.out",
        });
        const rotateY = gsap.quickTo(heroLayer, "rotationY", {
          duration: 0.8,
          ease: "power3.out",
        });
        const enter = () => hero.classList.add("hero-depth-active");
        const move = (event: PointerEvent) => {
          const rect = hero.getBoundingClientRect();
          const px = (event.clientX - rect.left) / rect.width;
          const py = (event.clientY - rect.top) / rect.height;
          rotateX((0.5 - py) * 2.4);
          rotateY((px - 0.5) * 2.8);
          hero.style.setProperty("--hero-light-x", `${px * 100}%`);
          hero.style.setProperty("--hero-light-y", `${py * 100}%`);
        };
        const leave = () => {
          rotateX(0);
          rotateY(0);
          hero.classList.remove("hero-depth-active");
          hero.style.removeProperty("--hero-light-x");
          hero.style.removeProperty("--hero-light-y");
        };
        hero.addEventListener("pointerenter", enter);
        hero.addEventListener("pointermove", move, { passive: true });
        hero.addEventListener("pointerleave", leave);
        cleanup.push(() => {
          hero.removeEventListener("pointerenter", enter);
          hero.removeEventListener("pointermove", move);
          hero.removeEventListener("pointerleave", leave);
          gsap.set(heroLayer, { clearProps: "transform" });
        });
      }
      const selector =
        ".event-card, .sponsor-card, .house-card, .academy-card, .memory-card, .order-card, .about-copy.parchment-sheet, .campus-panel, .sponsor-invite, .invitation";
      const attached = new WeakSet<HTMLElement>();
      const attachCards = () =>
        gsap.utils.toArray<HTMLElement>(selector).forEach((element) => {
          if (attached.has(element)) return;
          attached.add(element);
          const x = gsap.quickTo(element, "rotationY", {
            duration: 0.45,
            ease: "power3.out",
          });
          const y = gsap.quickTo(element, "rotationX", {
            duration: 0.45,
            ease: "power3.out",
          });
          let rect: DOMRect;
          const enter = () => {
            rect = element.getBoundingClientRect();
            element.classList.add("magic-card-active");
            gsap.to(element, {
              y: -8,
              scale: 1.015,
              duration: 0.35,
              ease: "power3.out",
              overwrite: "auto",
            });
          };
          const move = (event: PointerEvent) => {
            if (!rect) rect = element.getBoundingClientRect();
            const px = (event.clientX - rect.left) / rect.width;
            const py = (event.clientY - rect.top) / rect.height;
            x((px - 0.5) * 9);
            y((0.5 - py) * 9);
            element.style.setProperty("--glow-x", `${px * 100}%`);
            element.style.setProperty("--glow-y", `${py * 100}%`);
          };
          const leave = () => {
            x(0);
            y(0);
            element.classList.remove("magic-card-active");
            gsap.to(element, {
              y: 0,
              scale: 1,
              duration: 0.5,
              ease: "power3.out",
              overwrite: "auto",
            });
          };
          element.addEventListener("pointerenter", enter);
          element.addEventListener("pointermove", move, { passive: true });
          element.addEventListener("pointerleave", leave);
          cleanup.push(() => {
            element.removeEventListener("pointerenter", enter);
            element.removeEventListener("pointermove", move);
            element.removeEventListener("pointerleave", leave);
            element.classList.remove("magic-card-active");
            gsap.set(element, { clearProps: "transform" });
          });
        });
      attachCards();
      const observer = new MutationObserver((records) => {
        const newCards = records.some((record) =>
          [...record.addedNodes].some(
            (node) =>
              node instanceof Element &&
              (node.matches(selector) || node.querySelector(selector)),
          ),
        );
        if (newCards) ctx.add(attachCards);
      });
      const main = document.getElementById("main-content");
      if (main) observer.observe(main, { childList: true, subtree: true });
      cleanup.push(() => observer.disconnect());
    });
    const refresh = window.setTimeout(() => ScrollTrigger.refresh(), 120);
    return () => {
      window.clearTimeout(refresh);
      cleanup.forEach((fn) => fn());
      ctx.revert();
    };
  }, [enabled, ready, pathname]);

  return null;
}

"use client";

import { useEffect, useRef } from "react";

/**
 * ImmersiveEffects - Clean 3D scroll effects that don't block content
 * Desktop only, performance optimized
 */
export function ImmersiveEffects() {
  const initialized = useRef(false);

  useEffect(() => {
    // Only on desktop
    if (typeof window === 'undefined') return;
    if (window.innerWidth < 1024 || 'ontouchstart' in window) return;
    if (initialized.current) return;
    initialized.current = true;

    // Add CSS
    const style = document.createElement('style');
    style.id = 'immersive-fx';
    style.textContent = `
      /* ===== FLOATING PARTICLES ===== */
      .scroll-particle {
        position: fixed;
        width: 3px;
        height: 3px;
        background: #ffd700;
        border-radius: 50%;
        pointer-events: none;
        z-index: 10;
        opacity: 0.4;
        box-shadow: 0 0 6px #ffd700;
      }

      /* ===== SECTION REVEALS ===== */
      [data-hogwarts-scroll] .drop-shadow-\\[0_3px_18px_rgba\\(0\\,0\\,0\\,0\\.95\\)\\] {
        transition: transform 0.4s ease, opacity 0.4s ease;
      }

      [data-hogwarts-scroll] .pointer-events-auto .drop-shadow-\\[0_3px_18px_rgba\\(0\\,0\\,0\\,0\\.95\\)\\] {
        backdrop-filter: blur(8px);
        background: rgba(0,0,0,0.3);
        border: 1px solid rgba(255,215,0,0.1);
        border-radius: 12px;
        padding: 16px;
      }

      /* ===== BUTTON ENHANCEMENTS ===== */
      .hero a[href="/registrations"] {
        transition: transform 0.3s ease, box-shadow 0.3s ease;
      }

      .hero a[href="/registrations"]:hover {
        transform: translateY(-3px);
        box-shadow: 0 10px 30px rgba(255,215,0,0.3), 0 0 20px rgba(255,215,0,0.2);
      }

      .hero a[href="#journey"]:hover {
        transform: translateY(-2px);
        background: rgba(255,255,255,0.1);
      }

      /* ===== TEXT GLOW ON SCROLL ===== */
      [data-hogwarts-scroll] h2 {
        transition: text-shadow 0.3s ease;
      }

      [data-hogwarts-scroll] .pointer-events-auto h2 {
        text-shadow: 0 0 20px rgba(255,215,0,0.3);
      }

      /* ===== TIMELINE GLOW ===== */
      [data-hogwarts-scroll] .bg-brand {
        box-shadow: 0 0 15px var(--brand), 0 0 30px rgba(255,215,0,0.4);
      }

      /* ===== STATS POP ===== */
      [data-hogwarts-scroll] .font-serif.font-bold {
        transition: transform 0.3s ease, text-shadow 0.3s ease;
      }

      [data-hogwarts-scroll] .font-serif.font-bold:hover {
        transform: scale(1.1);
        text-shadow: 0 0 20px currentColor;
      }

      /* ===== LINK HOVER ===== */
      [data-hogwarts-scroll] a {
        transition: transform 0.2s ease;
      }

      [data-hogwarts-scroll] a:hover {
        transform: translateX(3px);
      }

      /* ===== GOLDEN SCROLLBAR ===== */
      ::-webkit-scrollbar {
        width: 8px;
      }
      ::-webkit-scrollbar-track {
        background: #0a0a0a;
      }
      ::-webkit-scrollbar-thumb {
        background: linear-gradient(180deg, #ffd700, #cc9900);
        border-radius: 4px;
      }
      ::-webkit-scrollbar-thumb:hover {
        background: linear-gradient(180deg, #ffdd33, #ffd700);
      }

      /* ===== SELECTION ===== */
      ::selection {
        background: rgba(255,215,0,0.3);
      }

      /* ===== REDUCED MOTION ===== */
      @media (prefers-reduced-motion: reduce) {
        .scroll-particle { display: none !important; }
        * { transition-duration: 0.01ms !important; }
      }
    `;
    document.head.appendChild(style);

    // Create floating particles
    const particles: HTMLDivElement[] = [];
    for (let i = 0; i < 15; i++) {
      const p = document.createElement('div');
      p.className = 'scroll-particle';
      p.style.left = `${10 + Math.random() * 80}%`;
      p.style.top = `${Math.random() * 100}%`;
      document.body.appendChild(p);
      particles.push(p);
    }

    // Scroll handler
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          const scrollY = window.scrollY;

          // Parallax particles
          particles.forEach((p, i) => {
            const speed = 0.1 + (i % 5) * 0.05;
            p.style.transform = `translateY(${-scrollY * speed}px)`;
            if (!p.dataset.origY) p.dataset.origY = p.style.top;
          });

          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll(); // Initial call

    return () => {
      window.removeEventListener('scroll', handleScroll);
      style.remove();
      particles.forEach(p => p.remove());
    };
  }, []);

  return null;
}

/**
 * ClickSparkle - Simple click effect
 */
export function ClickSparkle() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.innerWidth < 1024) return;

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('a, button')) return;

      // Create sparkles
      for (let i = 0; i < 8; i++) {
        const sparkle = document.createElement('div');
        const angle = (360 / 8) * i * (Math.PI / 180);
        const distance = 30 + Math.random() * 20;
        
        sparkle.style.cssText = `
          position: fixed;
          left: ${e.clientX}px;
          top: ${e.clientY}px;
          width: 4px;
          height: 4px;
          background: #ffd700;
          border-radius: 50%;
          pointer-events: none;
          z-index: 99999;
          box-shadow: 0 0 6px #ffd700;
          transition: all 0.4s ease-out;
        `;
        document.body.appendChild(sparkle);

        // Animate
        requestAnimationFrame(() => {
          sparkle.style.transform = `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance}px)`;
          sparkle.style.opacity = '0';
        });

        // Cleanup
        setTimeout(() => sparkle.remove(), 400);
      }
    };

    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  return null;
}

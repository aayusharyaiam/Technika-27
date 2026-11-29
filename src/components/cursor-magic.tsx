"use client";

import { useEffect, useRef, useState } from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  hue: number;
}

export function CursorMagic() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particle[]>([]);
  const animationRef = useRef<number | undefined>(undefined);
  const lastSpawn = useRef(0);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    // Only enable on desktop with mouse
    const isDesktop = window.innerWidth >= 1024 && !('ontouchstart' in window);
    setEnabled(isDesktop);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });

    const handleMouseMove = (e: MouseEvent) => {
      const now = performance.now();
      if (now - lastSpawn.current < 60) return; // ~16fps spawn rate
      lastSpawn.current = now;

      // Spawn 1-2 particles
      const count = Math.random() > 0.5 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        particles.current.push({
          x: e.clientX,
          y: e.clientY,
          vx: (Math.random() - 0.5) * 1.2,
          vy: (Math.random() - 0.5) * 1.2 - 0.3,
          life: 1,
          size: Math.random() * 2.5 + 1,
          hue: Math.random() * 30 + 40, // Golden
        });
      }

      // Max 40 particles
      if (particles.current.length > 40) {
        particles.current.splice(0, particles.current.length - 40);
      }
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    const animate = () => {
      ctx.clearRect(0, 0, width, height);

      const arr = particles.current;
      let writeIndex = 0;

      for (let i = 0; i < arr.length; i++) {
        const p = arr[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.012;
        p.life -= 0.025;

        if (p.life > 0) {
          ctx.globalAlpha = p.life * 0.7;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
          ctx.fillStyle = `hsl(${p.hue}, 85%, 60%)`;
          ctx.fill();
          arr[writeIndex++] = p;
        }
      }
      ctx.globalAlpha = 1;
      arr.length = writeIndex;

      animationRef.current = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", handleMouseMove);
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-[9999]"
      aria-hidden="true"
    />
  );
}

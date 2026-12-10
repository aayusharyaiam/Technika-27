"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

type CursorState = "default" | "pointer" | "grab" | "grabbing" | "text";

function resolveCursorState(
  target: Element | null,
  grabbingActive: boolean,
): CursorState {
  if (grabbingActive) return "grabbing";
  if (!target) return "default";

  const el = target as HTMLElement;
  const inlineCursor = el.style?.cursor;
  const explicit = target.closest<HTMLElement>("[data-cursor]")?.dataset.cursor;

  if (
    inlineCursor === "text" ||
    explicit === "text" ||
    target.closest(
      'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"], .cursor-text',
    )
  ) {
    return "text";
  }

  if (
    inlineCursor === "grabbing" ||
    explicit === "grabbing" ||
    target.closest(".is-panning, .cursor-grabbing")
  ) {
    return "grabbing";
  }

  if (
    inlineCursor === "grab" ||
    explicit === "grab" ||
    target.closest(".campus-map-svg, .cursor-grab")
  ) {
    return "grab";
  }

  if (
    inlineCursor === "pointer" ||
    explicit === "pointer" ||
    target.closest(
      'a, button:not(:disabled), select:not(:disabled), summary, [role="button"]:not([aria-disabled="true"]), [role="tab"], [role="link"], [role="menuitem"], [role="option"], label[for], label:has(input[type="checkbox"], input[type="radio"]), input[type="button"], input[type="submit"], input[type="reset"], input[type="checkbox"], input[type="radio"], .cursor-pointer, .map-marker, .tk-nav-item, .tk-dd-item, .nav-link, .text-link, .button',
    )
  ) {
    return "pointer";
  }

  return "default";
}

export function WandCursor() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cursor = ref.current;
    if (!cursor || !window.matchMedia("(pointer: fine)").matches) return;

    let frame = 0;
    let x = -100;
    let y = -100;
    let visible = false;
    let isDown = false;
    let grabbingActive = false;
    let currentState: CursorState = "default";

    const applyState = (next: CursorState) => {
      if (next !== currentState) {
        currentState = next;
        cursor.dataset.state = next;
      }
      cursor.style.opacity = !visible || next === "text" ? "0" : "1";
    };

    const syncAtPoint = (fallbackTarget?: EventTarget | null) => {
      const hit =
        document.elementFromPoint(x, y) ??
        (fallbackTarget instanceof Element ? fallbackTarget : null);
      applyState(resolveCursorState(hit, grabbingActive));
    };

    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      x = event.clientX;
      y = event.clientY;
      visible = true;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        cursor.style.transform = `translate3d(${x}px,${y}px,0)`;
        document.documentElement.dataset.wand = "ready";
        syncAtPoint(event.target);
      });
    };

    const hide = () => {
      visible = false;
      isDown = false;
      grabbingActive = false;
      cursor.classList.remove("wand-casting");
      cursor.style.opacity = "0";
      delete document.documentElement.dataset.wand;
    };

    const down = (event: PointerEvent) => {
      if (event.pointerType === "touch" || event.button !== 0) return;
      x = event.clientX;
      y = event.clientY;
      isDown = true;
      cursor.style.transform = `translate3d(${x}px,${y}px,0)`;

      const hit =
        document.elementFromPoint(x, y) ??
        (event.target instanceof Element ? event.target : null);
      const baseState = resolveCursorState(hit, false);
      if (baseState === "grab" || baseState === "grabbing") {
        grabbingActive = true;
      }
      cursor.classList.add("wand-casting");
      syncAtPoint(hit);
    };

    const up = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      isDown = false;
      grabbingActive = false;
      cursor.classList.remove("wand-casting");
      x = event.clientX;
      y = event.clientY;
      syncAtPoint(event.target);
    };

    const onScroll = () => {
      if (!visible || isDown || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        syncAtPoint();
      });
    };

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("pointerup", up, { passive: true });
    window.addEventListener("pointercancel", up, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.documentElement.addEventListener("pointerleave", hide);
    window.addEventListener("blur", hide);

    return () => {
      cancelAnimationFrame(frame);
      hide();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("scroll", onScroll);
      document.documentElement.removeEventListener("pointerleave", hide);
      window.removeEventListener("blur", hide);
    };
  }, []);

  return (
    <div className="wand-cursor-viewport" aria-hidden="true">
      <div ref={ref} className="photographic-wand" data-state="default">
        {/* Default: Original Photographic Wand Pointer (hotspot at tip 4,4) */}
        <span className="wand-layer wand-layer-default">
          <Image
            src="/images/wand-pointer.png"
            width={54}
            height={54}
            alt=""
            unoptimized
          />
          <span className="wand-tip-pin" />
        </span>

        {/* Pointer: Deathly Hallows Symbol (top apex hotspot at 14,3) */}
        <span className="wand-layer wand-layer-pointer">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
            {/* Dark obsidian outline for crisp visibility on both parchment & sky */}
            <path
              d="M14 3L25 23.5H3L14 3Z"
              fill="rgba(10, 12, 20, 0.78)"
              stroke="#07080d"
              strokeWidth="3.6"
              strokeLinejoin="round"
            />
            <circle
              cx="14"
              cy="17"
              r="5.6"
              stroke="#07080d"
              strokeWidth="3.4"
            />
            <line
              x1="14"
              y1="3"
              x2="14"
              y2="23.5"
              stroke="#07080d"
              strokeWidth="3.4"
              strokeLinecap="round"
            />
            {/* Deathly Hallows gold/house foreground strokes */}
            <path
              d="M14 3L25 23.5H3L14 3Z"
              stroke="var(--fg-brand, var(--gold, #e2bd62))"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <circle
              cx="14"
              cy="17"
              r="5.6"
              stroke="#f5ebd2"
              strokeWidth="1.5"
            />
            <line
              x1="14"
              y1="3"
              x2="14"
              y2="23.5"
              stroke="var(--fg-brand, var(--gold, #e2bd62))"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <circle cx="14" cy="3" r="1.4" fill="#fff7e0" />
          </svg>
        </span>

        {/* Grab / Grabbing: Open Hand on hover, clenched fist while dragging (centered 16,16) */}
        <span className="wand-layer wand-layer-grab">
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
            <path
              d="M8.5 15V9.2C8.5 8.1 9.3 7.3 10.3 7.3C11.2 7.3 12 8.1 12 9.2V13.4V6.6C12 5.5 12.8 4.7 13.8 4.7C14.8 4.7 15.6 5.5 15.6 6.6V13.1V5.9C15.6 4.8 16.4 4 17.5 4C18.5 4 19.3 4.8 19.3 5.9V13.4V8.5C19.3 7.4 20.1 6.6 21.1 6.6C22.1 6.6 22.9 7.4 22.9 8.5V18.2C22.9 22.4 19.8 25.8 15.7 25.8H14C10.8 25.8 8.2 23.7 7.1 20.4L5.8 17C5.4 15.8 6.1 14.5 7.2 14.2C7.8 14.1 8.3 14.4 8.5 15Z"
              fill="#171922"
              stroke="#07080c"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d="M8.5 15V9.2C8.5 8.1 9.3 7.3 10.3 7.3C11.2 7.3 12 8.1 12 9.2V13.4V6.6C12 5.5 12.8 4.7 13.8 4.7C14.8 4.7 15.6 5.5 15.6 6.6V13.1V5.9C15.6 4.8 16.4 4 17.5 4C18.5 4 19.3 4.8 19.3 5.9V13.4V8.5C19.3 7.4 20.1 6.6 21.1 6.6C22.1 6.6 22.9 7.4 22.9 8.5V18.2C22.9 22.4 19.8 25.8 15.7 25.8H14C10.8 25.8 8.2 23.7 7.1 20.4L5.8 17C5.4 15.8 6.1 14.5 7.2 14.2C7.8 14.1 8.3 14.4 8.5 15Z"
              fill="#1c1f2b"
              stroke="#d5ccb4"
              strokeWidth="1.05"
              strokeLinejoin="round"
            />
            <path
              d="M11 16.5H20.5"
              stroke="var(--fg-brand, var(--gold, #e2bd62))"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
            <rect
              x="10.2"
              y="24"
              width="11"
              height="3.3"
              rx="1.2"
              fill="#12141c"
              stroke="var(--fg-brand, var(--gold, #e2bd62))"
              strokeWidth="1.2"
            />
            <path
              d="M3.2 11.8L1.4 13.6L3.2 15.4M28.8 11.8L30.6 13.6L28.8 15.4"
              stroke="var(--fg-brand, var(--gold, #e2bd62))"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>

        <span className="wand-layer wand-layer-grabbing">
          <svg width="30" height="30" viewBox="0 0 30 30" fill="none">
            <path
              d="M8.2 13.8C8.2 11.6 9.8 10.2 11.4 10.6V9.6C11.4 8.4 12.3 7.5 13.5 7.5C14.3 7.5 14.9 7.9 15.3 8.5C15.7 7.8 16.4 7.4 17.2 7.4C18.3 7.4 19.2 8.1 19.5 9C20.5 8.7 21.7 9.3 22 10.5L22.4 12.4C22.9 14.7 22.8 17.2 22 19.4C20.9 22.3 18.2 24.3 15.1 24.3H13.4C10.2 24.3 7.7 21.8 7.4 18.6L7.1 15.9C7 14.8 7.4 14 8.2 13.8Z"
              fill="#181a24"
              stroke="#07080c"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d="M8.2 13.8C8.2 11.6 9.8 10.2 11.4 10.6V9.6C11.4 8.4 12.3 7.5 13.5 7.5C14.3 7.5 14.9 7.9 15.3 8.5C15.7 7.8 16.4 7.4 17.2 7.4C18.3 7.4 19.2 8.1 19.5 9C20.5 8.7 21.7 9.3 22 10.5L22.4 12.4C22.9 14.7 22.8 17.2 22 19.4C20.9 22.3 18.2 24.3 15.1 24.3H13.4C10.2 24.3 7.7 21.8 7.4 18.6L7.1 15.9C7 14.8 7.4 14 8.2 13.8Z"
              fill="#1d202d"
              stroke="var(--fg-brand, var(--gold, #e2bd62))"
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            <path
              d="M11.4 13.4V10.6M15.3 13.1V8.5M19.5 13.3V9"
              stroke="#d5ccb4"
              strokeWidth="1.15"
              strokeLinecap="round"
            />
            <circle
              cx="15"
              cy="18.2"
              r="2.1"
              fill="var(--fg-brand, var(--gold, #e2bd62))"
            />
            <rect
              x="10"
              y="22.6"
              width="10"
              height="3.2"
              rx="1.2"
              fill="#12141c"
              stroke="var(--fg-brand, var(--gold, #e2bd62))"
              strokeWidth="1.2"
            />
          </svg>
        </span>
      </div>
    </div>
  );
}

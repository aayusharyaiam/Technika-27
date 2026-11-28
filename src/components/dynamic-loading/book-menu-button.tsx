"use client";

import { useState } from "react";
import "./book-menu.css";

type BookMenuButtonProps = {
  /** Whether the menu is open. The button is fully controlled by this. */
  open: boolean;
  onClick: () => void;
  /** id of the panel this button controls (aria-controls). */
  controls?: string;
  /** Extra classes for layout / reveal (e.g. `-mr-2 lg:hidden`). */
  className?: string;
};

function Book({ className }: { className: string }) {
  return (
    <span className={`tk-bm__book ${className}`}>
      <span className="tk-bm__pages" />
      <span className="tk-bm__spine" />
    </span>
  );
}

/**
 * Three stacked books. Open: the top book slides off, tips over the edge,
 * drops, bounces once and rests leaning on the stack. Close: it levitates
 * back, un-leans and settles on top. All motion is CSS (see book-menu.css).
 * Colours follow `--tk-accent`, so it re-themes with the house.
 */
export function BookMenuButton({
  open,
  onClick,
  controls,
  className = "",
}: BookMenuButtonProps) {
  // "idle" until the first toggle so the close glint never fires on page load.
  // Adjusted during render (same pattern as the navbar) – no effect needed.
  const [prevOpen, setPrevOpen] = useState(open);
  const [phase, setPhase] = useState<"idle" | "open" | "closed">(
    open ? "open" : "idle",
  );
  if (prevOpen !== open) {
    setPrevOpen(open);
    setPhase(open ? "open" : "closed");
  }

  return (
    <button
      type="button"
      aria-label={open ? "Close menu" : "Open menu"}
      aria-expanded={open}
      aria-controls={controls}
      data-state={phase}
      onClick={onClick}
      className={`tk-bm relative grid h-11 w-11 place-items-center outline-none focus-visible:ring-1 focus-visible:ring-white/60 ${className}`}
    >
      <span aria-hidden="true" className="tk-bm__scene">
        <span className="tk-bm__halo" />

        <Book className="tk-bm__book--base" />
        <Book className="tk-bm__book--mid" />

        {/* the moving book: slide (x) → fall (y) → tip/lean (r) */}
        <span className="tk-bm__top">
          <span className="tk-bm__x">
            <span className="tk-bm__y">
              <span className="tk-bm__r">
                <Book className="tk-bm__book--top" />
              </span>
            </span>
          </span>
        </span>

        <span className="tk-bm__dust tk-bm__dust--a" />
        <span className="tk-bm__dust tk-bm__dust--b" />
        <span className="tk-bm__glint" />
      </span>
    </button>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
  type Variants,
} from "motion/react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import "./technika.css";
// ⚠️ Adjust this path to wherever your HouseProvider / useHouse lives.
import { useHouse } from "@/components/house-provider";
import { getLogoPalette } from "./house-palette";
import { TechnikaBrand } from "./logo";
import { NavActions } from "./nav-actions";
import { NAV_ROUTES, type NavChild, type NavRoute } from "./nav-routes";
import { BookMenuButton } from "./book-menu-button";

type NavbarProps = {
  /** Routes to render. Defaults to NAV_ROUTES (nav-routes.ts). */
  routes?: NavRoute[];
  /**
   * `false` while the loader is playing: the brand stays hidden (the loader logo
   * lands on it) and the rest waits to blur in. Leave it out if you don't use the loader.
   */
  ready?: boolean;
};

const TEXT = "tk-nav-text text-[12px] font-bold uppercase tracking-[0.14em]";
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const matches = (pathname: string, href: string) =>
  href === "/"
    ? pathname === "/"
    : pathname === href || pathname.startsWith(`${href}/`);

const routeActive = (route: NavRoute, pathname: string) =>
  (route.href ? matches(pathname, route.href) : false) ||
  !!route.children?.some((child) => matches(pathname, child.href));

/** Blur-in reveal used while the loader is playing */
const revealState = (visible: boolean) =>
  visible
    ? { opacity: 1, y: 0, filter: "blur(0px)" }
    : { opacity: 0, y: 4, filter: "blur(8px)" };

/* ------------------------------ variants ------------------------------ */

const panelList: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05, delayChildren: 0.06 } },
};

const panelItem: Variants = {
  hidden: { opacity: 0, x: -10, filter: "blur(4px)" },
  show: {
    opacity: 1,
    x: 0,
    filter: "blur(0px)",
    transition: { duration: 0.35, ease: EASE },
  },
};

const mobileList: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.045, delayChildren: 0.08 } },
};

const mobileItem: Variants = {
  hidden: { opacity: 0, y: -8, filter: "blur(4px)" },
  show: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.3, ease: EASE },
  },
};

/* --------------------------- scramble text --------------------------- */

const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&*+<>/=";
const SCRAMBLE_MS = 380;

/**
 * While `active`, returns a string where each letter shows a random glyph
 * and then resolves (roughly left → right, with jitter) into the real text.
 */
function useScramble(text: string, active: boolean) {
  const reduce = useReducedMotion();
  const [frame, setFrame] = useState(text);

  useEffect(() => {
    if (!active || reduce) return;

    const chars = [...text];
    // when each char locks in (0‒1 of the animation): left-to-right + random jitter
    const lockAt = chars.map(
      (_, i) => (i / chars.length) * 0.55 + Math.random() * 0.45,
    );
    const start = performance.now();
    let raf = 0;
    let last = 0;

    const tick = (now: number) => {
      const p = Math.min(Math.max((now - start) / SCRAMBLE_MS, 0), 1);
      if (p >= 1) {
        setFrame(text);
        return;
      }
      if (now - last >= 35) {
        last = now;
        setFrame(
          chars
            .map((ch, i) =>
              /[a-z0-9]/i.test(ch) && p < lockAt[i]
                ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
                : ch,
            )
            .join(""),
        );
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, reduce, text]);

  return active && !reduce ? frame : text;
}

/**
 * The real text reserves the width (so scrambling never shifts the layout);
 * the scrambled frame is painted on top of it.
 */
function ScrambleText({
  text,
  active,
  className = "",
}: {
  text: string;
  active: boolean;
  className?: string;
}) {
  const shown = useScramble(text, active);
  return (
    <span className={`relative inline-block whitespace-nowrap ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="invisible">
        {text}
      </span>
      <span aria-hidden="true" className="absolute inset-0">
        {shown}
      </span>
    </span>
  );
}

/* -------------------------------- chevron -------------------------------- */

function Chevron({ open }: { open: boolean }) {
  return (
    <motion.svg
      viewBox="0 0 10 6"
      aria-hidden="true"
      className="h-1.5 w-2.5"
      initial={false}
      animate={{ rotate: open ? 180 : 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 26 }}
    >
      <path
        d="M1 1l4 4 4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </motion.svg>
  );
}

/* ---------------------------- desktop dropdown ---------------------------- */

function DropdownLink({
  child,
  routeIndex,
  pathname,
  hovered,
  onHover,
  onClose,
}: {
  child: NavChild;
  routeIndex: number;
  pathname: string;
  hovered: boolean;
  onHover: () => void;
  onClose: () => void;
}) {
  const childActive = matches(pathname, child.href);

  return (
    <motion.li variants={panelItem}>
      <Link
        href={child.href}
        aria-current={childActive ? "page" : undefined}
        onClick={onClose}
        onMouseEnter={onHover}
        onFocus={onHover}
        className="group relative block bg-[#080808] px-3.5 py-3 outline-none focus-visible:ring-1 focus-visible:ring-white/50"
      >
        {/* highlight that glides between rows */}
        {hovered && (
          <motion.span
            layoutId={`tk-dd-highlight-${routeIndex}`}
            aria-hidden="true"
            className="absolute inset-0 border-l-2 border-[var(--tk-accent)] bg-white/[0.06]"
            transition={{ type: "spring", stiffness: 520, damping: 40 }}
          />
        )}

        <span className="relative flex items-center justify-between gap-3">
          <ScrambleText
            text={child.label}
            active={hovered}
            className={`${TEXT} ${
              childActive
                ? "text-[var(--tk-accent)]"
                : hovered
                  ? "text-white"
                  : "text-[#e6e4df]"
            }`}
          />
          <motion.svg
            viewBox="0 0 12 10"
            aria-hidden="true"
            className="h-2.5 w-3 shrink-0 text-[var(--tk-accent)]"
            initial={false}
            animate={{ x: hovered ? 0 : -6, opacity: hovered ? 1 : 0 }}
            transition={{ duration: 0.25, ease: EASE }}
          >
            <path
              d="M1 5h9M6.5 1.5L10 5 6.5 8.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
            />
          </motion.svg>
        </span>

        {child.description && (
          <motion.span
            initial={false}
            animate={{ x: hovered ? 4 : 0, opacity: hovered ? 0.75 : 0.45 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="relative mt-1 block text-[12px] leading-snug text-white"
          >
            {child.description}
          </motion.span>
        )}
      </Link>
    </motion.li>
  );
}

/** Mounted only while open, so its hover state resets every time it opens. */
function DropdownPanel({
  route,
  routeIndex,
  pathname,
  onClose,
}: {
  route: NavRoute;
  routeIndex: number;
  pathname: string;
  onClose: () => void;
}) {
  const [hoverHref, setHoverHref] = useState<string | null>(null);

  return (
    // pt-3 bridges the gap so the pointer can travel from the button to the panel
    <motion.div
      className="absolute left-1/2 top-full z-10 w-72 pt-3"
      style={{ transformOrigin: "top center" }}
      initial={{
        opacity: 0,
        x: "-50%",
        y: -10,
        scale: 0.96,
        filter: "blur(6px)",
      }}
      animate={{ opacity: 1, x: "-50%", y: 0, scale: 1, filter: "blur(0px)" }}
      exit={{
        opacity: 0,
        x: "-50%",
        y: -6,
        scale: 0.98,
        filter: "blur(4px)",
        transition: { duration: 0.16, ease: "easeIn" },
      }}
      transition={{ duration: 0.28, ease: EASE }}
    >
      <motion.ul
        variants={panelList}
        initial="hidden"
        animate="show"
        onMouseLeave={() => setHoverHref(null)}
        className="tk-stripes relative rounded-[3px] border border-white/10 p-1.5 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)]"
      >
        {route.children?.map((child) => (
          <DropdownLink
            key={child.href}
            child={child}
            routeIndex={routeIndex}
            pathname={pathname}
            hovered={hoverHref === child.href}
            onHover={() => setHoverHref(child.href)}
            onClose={onClose}
          />
        ))}
      </motion.ul>
    </motion.div>
  );
}

/* ---------------------------- desktop item ---------------------------- */

function DesktopItem({
  route,
  index,
  pathname,
  ready,
  hovered,
  open,
  onHover,
  onOpen,
  onClose,
  onToggle,
}: {
  route: NavRoute;
  index: number;
  pathname: string;
  ready: boolean;
  hovered: boolean;
  open: boolean;
  onHover: () => void;
  onOpen: () => void;
  onClose: () => void;
  onToggle: () => void;
}) {
  const active = routeActive(route, pathname);
  const hasChildren = !!route.children?.length;

  const itemClass = `${TEXT} relative inline-flex items-center whitespace-nowrap px-2.5 py-2.5 outline-none transition-colors duration-200 hover:text-white focus-visible:text-white focus-visible:ring-1 focus-visible:ring-white/50 xl:px-3.5 ${
    active ? "text-[var(--tk-accent)]" : "text-[#d6d4cf]"
  }`;

  const inner = (
    <>
      {/* hover pill that glides from item to item */}
      {hovered && (
        <motion.span
          layoutId="tk-nav-pill"
          aria-hidden="true"
          className="absolute inset-0 rounded-[2px] bg-white/[0.07]"
          transition={{ type: "spring", stiffness: 500, damping: 38 }}
        />
      )}
      <span className="relative inline-flex items-center gap-1.5">
        <ScrambleText text={route.label} active={hovered} />
        {hasChildren && <Chevron open={open} />}
      </span>
      <motion.span
        aria-hidden="true"
        className="absolute inset-x-3.5 bottom-1 h-px origin-left bg-[var(--tk-accent)]"
        initial={false}
        animate={{ scaleX: active ? 1 : 0 }}
        transition={{ duration: 0.3, ease: EASE }}
      />
    </>
  );

  return (
    <motion.li
      className="relative"
      initial={false}
      animate={revealState(ready)}
      transition={{
        duration: 0.7,
        ease: EASE,
        delay: ready ? 0.25 + index * 0.07 : 0,
      }}
      onMouseEnter={() => {
        onHover();
        if (hasChildren && window.matchMedia("(hover: hover)").matches)
          onOpen();
      }}
      onMouseLeave={() => hasChildren && onClose()}
      onFocus={onHover}
      onBlur={(e) => {
        if (
          hasChildren &&
          !e.currentTarget.contains(e.relatedTarget as Node | null)
        )
          onClose();
      }}
    >
      {hasChildren ? (
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="true"
          className={itemClass}
          onClick={(e) => {
            // A real mouse click is already covered by hover; keyboard / touch toggle.
            const hoverDevice = window.matchMedia("(hover: hover)").matches;
            if (e.detail === 0 || !hoverDevice) onToggle();
          }}
        >
          {inner}
        </button>
      ) : (
        <Link
          href={route.href ?? "#"}
          aria-current={active ? "page" : undefined}
          className={itemClass}
        >
          {inner}
        </Link>
      )}

      <AnimatePresence>
        {hasChildren && open && (
          <DropdownPanel
            key="panel"
            route={route}
            routeIndex={index}
            pathname={pathname}
            onClose={onClose}
          />
        )}
      </AnimatePresence>
    </motion.li>
  );
}

/* ----------------------------- mobile items ----------------------------- */

function MobileSubLink({
  child,
  index,
  pathname,
  onNavigate,
}: {
  child: NavChild;
  index: number;
  pathname: string;
  onNavigate: () => void;
}) {
  const [hot, setHot] = useState(false);
  const childActive = matches(pathname, child.href);

  return (
    <motion.li
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.06 + index * 0.045, duration: 0.3, ease: EASE }}
    >
      <Link
        href={child.href}
        aria-current={childActive ? "page" : undefined}
        onClick={onNavigate}
        onPointerEnter={() => setHot(true)}
        onPointerLeave={() => setHot(false)}
        onFocus={() => setHot(true)}
        onBlur={() => setHot(false)}
        className="block border-l border-white/15 bg-[#080808]/90 py-3 pl-6 pr-4 outline-none focus-visible:ring-1 focus-visible:ring-white/50"
      >
        <ScrambleText
          text={child.label}
          active={hot}
          className={`${TEXT} ${childActive ? "text-[var(--tk-accent)]" : "text-[#cfcdc8]"}`}
        />
        {child.description && (
          <span className="mt-0.5 block text-[12px] text-white/45">
            {child.description}
          </span>
        )}
      </Link>
    </motion.li>
  );
}

function MobileItem({
  route,
  index,
  pathname,
  open,
  onToggle,
  onNavigate,
}: {
  route: NavRoute;
  index: number;
  pathname: string;
  open: boolean;
  onToggle: () => void;
  onNavigate: () => void;
}) {
  const active = routeActive(route, pathname);
  const [hot, setHot] = useState(false);

  const rowClass = `${TEXT} flex w-full items-center justify-between bg-[#080808] px-4 py-4 text-left text-[13px] outline-none focus-visible:ring-1 focus-visible:ring-white/50 ${
    active ? "text-[var(--tk-accent)]" : "text-[#e6e4df]"
  }`;
  const hoverProps = {
    onPointerEnter: () => setHot(true),
    onPointerLeave: () => setHot(false),
    onFocus: () => setHot(true),
    onBlur: () => setHot(false),
  };

  if (!route.children?.length) {
    return (
      <motion.li
        variants={mobileItem}
        whileTap={{ scale: 0.985 }}
        className="mb-1.5"
      >
        <Link
          href={route.href ?? "#"}
          aria-current={active ? "page" : undefined}
          onClick={onNavigate}
          className={rowClass}
          {...hoverProps}
        >
          <ScrambleText text={route.label} active={hot} />
        </Link>
      </motion.li>
    );
  }

  return (
    <motion.li variants={mobileItem} className="mb-1.5">
      <motion.button
        type="button"
        aria-expanded={open}
        aria-controls={`tk-sub-${index}`}
        onClick={onToggle}
        whileTap={{ scale: 0.985 }}
        className={rowClass}
        {...hoverProps}
      >
        <ScrambleText text={route.label} active={hot} />
        <Chevron open={open} />
      </motion.button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            id={`tk-sub-${index}`}
            key="sub"
            className="overflow-hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            {route.children.map((child, ci) => (
              <MobileSubLink
                key={child.href}
                child={child}
                index={ci}
                pathname={pathname}
                onNavigate={onNavigate}
              />
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

/* -------------------------------- navbar -------------------------------- */

export function Navbar({ routes = NAV_ROUTES, ready = true }: NavbarProps) {
  const pathname = usePathname();
  const { house } = useHouse();
  const accent = getLogoPalette(house).mid;

  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSub, setMobileSub] = useState<number | null>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [prevPathname, setPrevPathname] = useState(pathname);
  const headerContainerRef = useRef<HTMLDivElement>(null);
  const desktopNavRef = useRef<HTMLElement>(null);

  // Reset open menus immediately during render when route changes (no effect cascade)
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    if (mobileOpen) setMobileOpen(false);
    if (mobileSub !== null) setMobileSub(null);
    if (openIndex !== null) setOpenIndex(null);
    if (hoverIndex !== null) setHoverIndex(null);
  }

  // Desktop dropdown: click outside / Escape closes it
  useEffect(() => {
    if (openIndex === null) return;
    const onPointer = (e: PointerEvent) => {
      if (!desktopNavRef.current?.contains(e.target as Node))
        setOpenIndex(null);
    };
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && setOpenIndex(null);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [openIndex]);

  // Mobile menu: outside tap / Escape closes; growing past lg breakpoint resets it
  useEffect(() => {
    if (!mobileOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (!headerContainerRef.current?.contains(e.target as Node))
        setMobileOpen(false);
    };
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && setMobileOpen(false);
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => mq.matches && setMobileOpen(false);
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onChange);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onChange);
    };
  }, [mobileOpen]);

  const closeMobile = () => setMobileOpen(false);

  return (
    <MotionConfig reducedMotion="user">
      <header
        style={{ "--tk-accent": accent } as CSSProperties}
        aria-hidden={!ready || undefined}
        className="tk-nav pointer-events-none fixed inset-x-0 top-0 z-50 w-full text-white"
      >
        <div
          ref={headerContainerRef}
          className={`${ready ? "pointer-events-auto" : "pointer-events-none"} relative w-full`}
        >
          {/* ------------- the bar: left | middle | right ------------- */}
          <div className="relative">
            <div aria-hidden="true" className="tk-stripes absolute inset-0" />

            <div className="relative grid h-14 grid-cols-[1fr_auto] items-center px-4 sm:h-16 lg:h-[72px] lg:grid-cols-[1fr_auto_1fr] lg:px-8">
              {/* LEFT – brand (the loader logo lands exactly on this element) */}
              <div className="flex items-center justify-self-start">
                <Link
                  href="/"
                  aria-label="Technika home"
                  data-tk-nav-brand
                  className={`inline-flex outline-none focus-visible:ring-1 focus-visible:ring-white/60 focus-visible:ring-offset-4 focus-visible:ring-offset-[#080808] ${
                    ready ? "opacity-100" : "opacity-0"
                  }`}
                >
                  <TechnikaBrand className="text-[1.85rem] sm:text-[2.2rem]" />
                </Link>
              </div>

              {/* MIDDLE – navigation (desktop) */}
              <nav
                ref={desktopNavRef}
                aria-label="Primary"
                className="hidden lg:block"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                    setHoverIndex(null);
                }}
              >
                <ul
                  className="flex items-center gap-1"
                  onMouseLeave={() => setHoverIndex(null)}
                >
                  {routes.map((route, i) => (
                    <DesktopItem
                      key={route.label}
                      route={route}
                      index={i}
                      pathname={pathname}
                      ready={ready}
                      hovered={hoverIndex === i}
                      open={openIndex === i}
                      onHover={() => setHoverIndex(i)}
                      onOpen={() => setOpenIndex(i)}
                      onClose={() =>
                        setOpenIndex((cur) => (cur === i ? null : cur))
                      }
                      onToggle={() =>
                        setOpenIndex((cur) => (cur === i ? null : i))
                      }
                    />
                  ))}
                </ul>
              </nav>

              {/* RIGHT – Common Room + Register / Profile (desktop) */}
              <motion.div
                className="hidden justify-self-end lg:block"
                initial={false}
                animate={revealState(ready)}
                transition={{
                  duration: 0.7,
                  ease: EASE,
                  delay: ready ? 0.45 : 0,
                }}
              >
                <NavActions />
              </motion.div>

              {/* Mobile toggle */}
              <BookMenuButton
                open={mobileOpen}
                onClick={() => setMobileOpen((v) => !v)}
                controls="tk-mobile-menu"
                className={`-mr-2 justify-self-end transition-[opacity,filter] duration-700 motion-reduce:transition-none lg:hidden ${
                  ready ? "opacity-100 blur-[0px]" : "opacity-0 blur-[8px]"
                }`}
              />
            </div>
          </div>

          {/* ------------- mobile menu: its own striped panel under the bar ------------- */}
          <AnimatePresence>
            {mobileOpen && (
              <motion.div
                id="tk-mobile-menu"
                key="mobile-menu"
                className="absolute inset-x-0 top-full mt-2 lg:hidden"
                initial={{ opacity: 0, y: -10, filter: "blur(8px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{
                  opacity: 0,
                  y: -8,
                  filter: "blur(6px)",
                  transition: { duration: 0.18, ease: "easeIn" },
                }}
                transition={{ duration: 0.3, ease: EASE }}
              >
                <div className="tk-stripes relative max-h-[calc(100dvh-5.5rem)] overflow-y-auto rounded-[3px] border border-white/10">
                  <nav aria-label="Mobile">
                    <motion.ul
                      variants={mobileList}
                      initial="hidden"
                      animate="show"
                      className="flex flex-col p-2"
                    >
                      {routes.map((route, i) => (
                        <MobileItem
                          key={route.label}
                          route={route}
                          index={i}
                          pathname={pathname}
                          open={mobileSub === i}
                          onToggle={() =>
                            setMobileSub((cur) => (cur === i ? null : i))
                          }
                          onNavigate={closeMobile}
                        />
                      ))}
                    </motion.ul>
                  </nav>

                  <div className="border-t border-white/10 p-2">
                    <NavActions variant="mobile" onNavigate={closeMobile} />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>
    </MotionConfig>
  );
}

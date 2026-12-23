"use client";

import type Lenis from "lenis";
import Image from "next/image";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import {
  AnimatePresence,
  LazyMotion,
  MotionConfig,
  domAnimation,
  m,
  useScroll,
  useSpring,
  useTransform,
  type Variants,
} from "motion/react";
import {
  AlertTriangle,
  ArrowUpRight,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { getSupabase } from "@/lib/supabase/client";
import { MerchBackdrop } from "./merch-backdrop";
import { ZipperStage } from "./zipper-stage";
import type { Chapter } from "./zipper-scene";

/* -------------------------------------------------------------------------- */
/*  Config & types                                                            */
/* -------------------------------------------------------------------------- */

/** Flip to `true` to open checkout. Until then visitors can only fill a cart. */
const SALES_OPEN = false;

interface CheckoutItem {
  productId: typeof PRODUCT.id;
  size: string;
  quantity: number;
}

interface CartItem extends CheckoutItem {
  key: string;
}

interface MerchOrder {
  id: string;
  title: string;
  status?: string;
  payment_url?: string;
  size?: string;
  amount?: number;
  quantity: number;
}

/** The only piece on sale. `type` is what the order API calls it. */
const PRODUCT = {
  id: "2474",
  type: "jacket",
  title: "Technika Zipper",
  price: 999,
  image: "/images/merch_front.png",
} as const;

/** Garment measurements in inches, from the official size reference. */
const SIZE_CHART = [
  { size: "S", chest: 40, length: 25, shoulder: 19, sleeve: 23.5 },
  { size: "M", chest: 42, length: 26, shoulder: 20, sleeve: 24 },
  { size: "L", chest: 44, length: 27, shoulder: 21, sleeve: 24.5 },
  { size: "XL", chest: 46, length: 28, shoulder: 22, sleeve: 25 },
  { size: "XXL", chest: 48, length: 29, shoulder: 23, sleeve: 25.5 },
  { size: "3XL", chest: 50, length: 31, shoulder: 25, sleeve: 27.5 },
] as const;
const MEASURES = ["chest", "length", "shoulder", "sleeve"] as const;

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const CART_STORAGE_KEY = "technika:merch-cart:v1";

const BASE_API_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "/api"
).replace(/\/$/, "");

/* -------------------------------------------------------------------------- */
/*  Motion presets                                                            */
/* -------------------------------------------------------------------------- */

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } },
};

const rise: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } },
};

const cn = (...c: Array<string | false | null | undefined>) =>
  c.filter(Boolean).join(" ");

/* -------------------------------------------------------------------------- */
/*  Network & environment helpers                                             */
/* -------------------------------------------------------------------------- */

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const client = getSupabase();
  if (!client) return headers;
  try {
    const {
      data: { session },
    } = await client.auth.getSession();
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    }
  } catch {
    /* backend handles unauthenticated fallback cleanly */
  }
  return headers;
}

async function fetchJson<T = Record<string, unknown>>(
  url: string,
  options?: RequestInit,
): Promise<{ resp: Response; data: T }> {
  const resp = await fetch(url, options);
  let data = {} as T;
  try {
    data = (await resp.json()) as T;
  } catch {
    data = {} as T;
  }
  return { resp, data };
}

function detectInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /FBAN|FBAV|Instagram|Line|MicroMessenger|Snapchat|LinkedInApp|WhatsApp|Twitter/i.test(
    navigator.userAgent || "",
  );
}

const emptySubscribe = () => () => {};

function readStoredCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CartItem =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as CartItem).key === "string" &&
          typeof (item as CartItem).productId === "string" &&
          typeof (item as CartItem).size === "string" &&
          typeof (item as CartItem).quantity === "number" &&
          (item as CartItem).quantity >= 1,
      )
      .filter((item) => item.productId === PRODUCT.id)
      .map(({ key, productId, size, quantity }) => ({
        key,
        productId,
        size,
        quantity,
      }));
  } catch {
    return [];
  }
}

/* -------------------------------------------------------------------------- */
/*  Small building blocks                                                     */
/* -------------------------------------------------------------------------- */

function SizeChips({
  value,
  onChange,
  name = "size",
}: {
  value: string;
  onChange: (size: string) => void;
  name?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Size"
      className="grid grid-cols-6 gap-1.5 sm:gap-2"
    >
      {SIZE_CHART.map(({ size }) => {
        const active = size === value;
        return (
          <label
            key={size}
            className={cn(
              "grid h-11 cursor-pointer place-items-center rounded-full border font-jakarta text-sm font-semibold transition-colors duration-200 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-[color:var(--ring)]",
              active
                ? "border-brand bg-brand text-brand-on"
                : "border-white/20 bg-black/40 text-[#eadbc0] hover:border-brand hover:text-fg-brand",
            )}
          >
            <input
              type="radio"
              name={name}
              value={size}
              checked={active}
              onChange={() => onChange(size)}
              className="sr-only"
            />
            {size}
          </label>
        );
      })}
    </div>
  );
}

function QtyStepper({
  value,
  onChange,
  label,
  max = 5,
  allowZeroRemove = false,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  max?: number;
  allowZeroRemove?: boolean;
}) {
  const willRemove = allowZeroRemove && value <= 1;
  const btn =
    "grid size-8 cursor-pointer place-items-center rounded-full text-[#eadbc0] transition-colors hover:text-fg-brand disabled:cursor-not-allowed disabled:opacity-35";
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex w-fit items-center rounded-full border border-white/10 bg-white/[0.04] p-0.5"
    >
      <m.button
        type="button"
        aria-label={
          willRemove
            ? `Remove ${label.toLowerCase()}`
            : `Decrease ${label.toLowerCase()}`
        }
        disabled={!allowZeroRemove && value <= 1}
        onClick={() => onChange(value - 1)}
        whileTap={{ scale: 0.86 }}
        className={cn(
          btn,
          willRemove && "hover:bg-rose-500/15 hover:text-rose-300",
        )}
      >
        <Minus size={13} />
      </m.button>
      <span className="grid w-8 place-items-center overflow-hidden font-jakarta text-xs font-semibold tabular-nums text-[#faf2e1]">
        <m.span
          key={value}
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.22, ease: EASE }}
        >
          {value}
        </m.span>
      </span>
      <m.button
        type="button"
        aria-label={`Increase ${label.toLowerCase()}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        whileTap={{ scale: 0.86 }}
        className={btn}
      >
        <Plus size={13} />
      </m.button>
    </div>
  );
}

function BrowserNotice() {
  const isInApp = useSyncExternalStore(
    emptySubscribe,
    detectInAppBrowser,
    () => false,
  );
  const [dismissed, setDismissed] = useState(false);

  return (
    <AnimatePresence initial>
      {isInApp && !dismissed && (
        <m.div
          key="in-app-notice"
          role="region"
          aria-label="External browser recommendation"
          className="overflow-hidden"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.5, ease: EASE }}
        >
          <div className="pb-6">
            <div className="flex flex-col gap-3 rounded-2xl border border-amber-400/35 bg-[#1b120b]/95 p-4 text-sm text-[#f4ebd6] sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
                  <AlertTriangle size={18} />
                </span>
                <div>
                  <p className="font-cinzel text-sm font-medium text-[#faf2e1]">
                    Open in Chrome or Safari for smooth checkout
                  </p>
                  <p className="mt-0.5 font-jakarta text-xs leading-relaxed text-[#d9c9a3]/85">
                    In-app browsers can block payment tabs. Tap the menu and
                    choose <strong>Open in Browser</strong>.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDismissed(true)}
                className="self-end rounded-full border border-white/15 px-3.5 py-1.5 font-jakarta text-xs font-medium text-zinc-200 transition hover:border-brand-border hover:bg-white/5 sm:self-center"
              >
                Dismiss
              </button>
            </div>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page sections                                                             */
/* -------------------------------------------------------------------------- */

/** A zip down the side of the stage: the slider follows the page scroll. */
function ZipTrack({ target }: { target: RefObject<HTMLElement | null> }) {
  const { scrollYProgress } = useScroll({
    target,
    offset: ["start start", "end end"],
  });
  const p = useSpring(scrollYProgress, { stiffness: 140, damping: 28 });
  const top = useTransform(p, (v) => `${v * 100}%`);
  const closed = useTransform(p, (v) => `inset(${v * 100}% 0 0 0)`);
  const open = useTransform(p, (v) => `inset(0 0 ${(1 - v) * 100}% 0)`);
  const teeth = (offset: number): CSSProperties => ({
    backgroundImage:
      "repeating-linear-gradient(180deg, var(--brand) 0 4px, transparent 4px 10px)",
    backgroundPositionY: offset,
  });

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-[12%] -left-6 hidden w-8 lg:block"
    >
      {/* below the slider the teeth still interlock */}
      <m.div className="absolute inset-0 opacity-80" style={{ clipPath: closed }}>
        <span className="absolute inset-y-0 left-[9px] w-[8px]" style={teeth(0)} />
        <span className="absolute inset-y-0 left-[15px] w-[8px]" style={teeth(5)} />
      </m.div>
      {/* above it they have parted */}
      <m.div className="absolute inset-0 opacity-40" style={{ clipPath: open }}>
        <span className="absolute inset-y-0 left-0 w-[7px]" style={teeth(0)} />
        <span className="absolute inset-y-0 right-0 w-[7px]" style={teeth(5)} />
      </m.div>
      <m.svg
        viewBox="0 0 32 64"
        className="absolute left-0 h-16 w-8 -translate-y-3"
        style={{ top }}
      >
        <path
          d="M3 0h26l-3 17a5 5 0 0 1-5 4H11a5 5 0 0 1-5-4Z"
          fill="var(--brand)"
        />
        <path
          d="M12 15h8v8l3 27a7 7 0 0 1-14 0l3-27Zm4 30a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"
          fill="#faf2e1"
          fillRule="evenodd"
        />
      </m.svg>
    </div>
  );
}

/** One scroll stop. On desktop the sticky stage illustrates it. */
function Detail({
  chapter,
  title,
  children,
  image,
}: {
  chapter: Chapter;
  title: string;
  children: ReactNode;
  /** Cropped photo for small screens, where the stage is not sticky. */
  image: { src: string; alt: string; className: string };
}) {
  return (
    <section
      data-chapter={chapter}
      className="flex flex-col justify-center py-12 lg:min-h-screen lg:py-24"
    >
      <div className="relative mb-7 aspect-[4/3] overflow-hidden rounded-3xl border border-white/10 bg-[#130c0a] lg:hidden">
        <Image
          src={image.src}
          alt={image.alt}
          fill
          sizes="(max-width: 1024px) 200vw, 1px"
          className={cn("object-cover", image.className)}
        />
      </div>
      <m.div
        variants={stagger}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.4 }}
      >
        <m.h2
          variants={rise}
          className="font-harryp text-5xl leading-none text-fg-brand sm:text-6xl"
        >
          {title}
        </m.h2>
        <m.p
          variants={rise}
          className="mt-5 max-w-[34ch] font-serif text-xl leading-relaxed text-[#eadbc0] sm:text-2xl"
        >
          {children}
        </m.p>
      </m.div>
    </section>
  );
}

function SizeTable({ selected }: { selected: string }) {
  return (
    <table className="mt-7 w-full max-w-xl border-collapse font-jakarta text-sm tabular-nums">
      <caption className="sr-only">Zipper measurements in inches</caption>
      <thead>
        <tr className="border-b border-brand-border text-left text-fg-brand">
          <th scope="col" className="py-3 pl-3 font-semibold">
            Size
          </th>
          {MEASURES.map((name) => (
            <th
              key={name}
              scope="col"
              className="py-3 pr-3 text-right font-semibold capitalize"
            >
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {SIZE_CHART.map((row) => (
          <tr
            key={row.size}
            className={cn(
              "border-b border-white/10 transition-colors duration-300",
              row.size === selected ? "bg-brand-soft text-white" : "text-[#d9c9a3]",
            )}
          >
            <th scope="row" className="py-3 pl-3 text-left font-semibold">
              {row.size}
            </th>
            {MEASURES.map((name) => (
              <td key={name} className="py-3 pr-3 text-right">
                {row[name]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* -------------------------------------------------------------------------- */
/*  Overlays: Cart Drawer, Orders Drawer                                      */
/* -------------------------------------------------------------------------- */

function CartDrawer({
  items,
  busy,
  onClose,
  onUpdateQty,
  onRemove,
  onClear,
  onCheckout,
}: {
  items: CartItem[];
  busy: boolean;
  onClose: () => void;
  onUpdateQty: (key: string, qty: number) => void;
  onRemove: (key: string) => void;
  onClear: () => void;
  onCheckout: () => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => panelRef.current?.focus({ preventScroll: true }), []);

  const totalCount = items.reduce((acc, item) => acc + item.quantity, 0);
  const checkoutDisabled = !SALES_OPEN || busy;

  return (
    <m.div
      key="cart"
      className="fixed inset-x-0 bottom-0 top-14 z-40 flex justify-end bg-black/75 sm:top-16 lg:top-[72px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <m.aside
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        data-overlay-panel
        data-lenis-prevent
        className="relative flex h-full w-full max-w-md flex-col border-l border-brand-border/60 bg-[#0e0809] text-[#f7f2e7] shadow-[-30px_0_90px_-20px_rgba(0,0,0,0.9)] outline-none"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{
          x: "100%",
          transition: { duration: 0.34, ease: [0.4, 0, 0.9, 0.4] },
        }}
        transition={{ type: "spring", stiffness: 290, damping: 32, mass: 0.9 }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-10 left-0 w-px"
          style={{
            background:
              "linear-gradient(180deg, transparent, var(--brand), transparent)",
          }}
        />

        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-6 py-5">
          <div>
            <p className="font-jakarta text-[11px] font-semibold uppercase tracking-[0.2em] text-fg-brand">
              Quartermaster’s satchel
            </p>
            <h3 className="mt-0.5 font-cinzel text-2xl font-medium text-[#faf2e1]">
              Your cart{totalCount > 0 ? ` (${totalCount})` : ""}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="cursor-pointer rounded-full border border-white/15 px-3 py-1.5 font-jakarta text-xs font-medium text-zinc-300 transition hover:border-brand-border hover:text-fg-brand"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close cart"
              className="grid size-9 cursor-pointer place-items-center rounded-full border border-white/15 bg-white/[0.04] text-zinc-300 transition hover:border-brand-border hover:text-white"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5">
          <AnimatePresence mode="popLayout" initial={false}>
            {items.length === 0 ? (
              <m.div
                key="empty-cart"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45, ease: EASE }}
                className="grid place-items-center gap-3 px-6 py-20 text-center"
              >
                <span className="relative grid size-20 place-items-center">
                  <m.span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border border-dashed border-brand-border/70"
                    animate={{ rotate: 360 }}
                    transition={{
                      duration: 40,
                      ease: "linear",
                      repeat: Infinity,
                    }}
                  />
                  <ShoppingBag
                    size={26}
                    strokeWidth={1.3}
                    className="text-fg-brand"
                  />
                </span>
                <p className="font-cinzel text-lg text-[#f7f2e7]">
                  Your cart is empty
                </p>
                <p className="max-w-[26ch] font-jakarta text-xs leading-relaxed text-zinc-400">
                  Pick your size and tap Add to cart.
                </p>
              </m.div>
            ) : (
              <m.ul key="cart-list" layout className="space-y-3">
                <AnimatePresence initial={false}>
                  {items.map((item) => (
                    <m.li
                      key={item.key}
                      layout
                      initial={{ opacity: 0, y: 16, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{
                        opacity: 0,
                        x: 30,
                        scale: 0.96,
                        transition: { duration: 0.25, ease: EASE },
                      }}
                      transition={{ duration: 0.35, ease: EASE }}
                      className="rounded-2xl border border-brand-border/45 bg-[#170e0b] p-4"
                    >
                      <div className="flex gap-3.5">
                        <div className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-[#23160f]">
                          <Image
                            src={PRODUCT.image}
                            alt=""
                            fill
                            sizes="64px"
                            className="object-contain p-1"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="truncate font-cinzel text-sm font-medium text-[#faf2e1]">
                                {PRODUCT.title}
                              </h4>
                              <p className="mt-0.5 font-jakarta text-xs text-zinc-400">
                                Size: {item.size}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemove(item.key)}
                              aria-label={`Remove ${PRODUCT.title}`}
                              className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-zinc-400 transition hover:bg-white/[0.06] hover:text-rose-300"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-3">
                            <QtyStepper
                              label={`${PRODUCT.title} cart quantity`}
                              value={item.quantity}
                              max={10}
                              allowZeroRemove
                              onChange={(q) => onUpdateQty(item.key, q)}
                            />
                            <span className="font-cinzel text-sm font-semibold tabular-nums text-fg-brand">
                              {rupees(PRODUCT.price * item.quantity)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </m.li>
                  ))}
                </AnimatePresence>
              </m.ul>
            )}
          </AnimatePresence>
        </div>

        {items.length > 0 && (
          <div className="border-t border-white/[0.08] bg-[#120a09] px-6 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between">
              <span className="font-cinzel text-base text-[#faf2e1]">Total</span>
              <span className="font-cinzel text-xl font-semibold tabular-nums text-fg-brand">
                {rupees(PRODUCT.price * totalCount)}
              </span>
            </div>

            <m.button
              type="button"
              disabled={checkoutDisabled}
              aria-disabled={checkoutDisabled}
              whileTap={checkoutDisabled ? undefined : { scale: 0.98 }}
              onClick={onCheckout}
              className={cn(
                "mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-2xl border px-5 font-jakarta text-xs font-semibold uppercase tracking-[0.14em] transition",
                checkoutDisabled
                  ? "cursor-not-allowed border-white/10 bg-white/[0.04] text-zinc-400/70"
                  : "cursor-pointer border-brand-border bg-brand text-brand-on shadow-glow-brand hover:bg-brand-hover",
              )}
            >
              {SALES_OPEN ? (
                <>
                  {busy ? "Processing…" : "Checkout"}
                  <ArrowUpRight size={15} />
                </>
              ) : (
                <>
                  <Lock size={13} />
                  Checkout opens soon
                </>
              )}
            </m.button>
          </div>
        )}
      </m.aside>
    </m.div>
  );
}

function statusStyle(status?: string) {
  if (status === "PAID")
    return "border border-emerald-400/35 bg-emerald-500/15 text-emerald-300";
  if (status === "PENDING")
    return "border border-amber-400/35 bg-amber-500/15 text-amber-300";
  return "border border-white/15 bg-white/[0.06] text-zinc-300";
}

function OrdersDrawer({
  orders,
  loading,
  error,
  checkingId,
  onClose,
  onRefresh,
  onCheck,
}: {
  orders: MerchOrder[];
  loading: boolean;
  error: string | null;
  checkingId: string | null;
  onClose: () => void;
  onRefresh: () => void;
  onCheck: (id: string) => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => panelRef.current?.focus({ preventScroll: true }), []);

  const view = loading
    ? "loading"
    : error
      ? "error"
      : orders.length === 0
        ? "empty"
        : "list";

  return (
    <m.div
      key="orders"
      className="fixed inset-x-0 bottom-0 top-14 z-40 flex justify-end bg-black/75 sm:top-16 lg:top-[72px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <m.aside
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="My merchandise orders"
        data-overlay-panel
        data-lenis-prevent
        className="relative flex h-full w-full max-w-md flex-col border-l border-brand-border/60 bg-[#0e0809] text-[#f7f2e7] shadow-[-30px_0_90px_-20px_rgba(0,0,0,0.9)] outline-none"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{
          x: "100%",
          transition: { duration: 0.34, ease: [0.4, 0, 0.9, 0.4] },
        }}
        transition={{ type: "spring", stiffness: 290, damping: 32, mass: 0.9 }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-10 left-0 w-px"
          style={{
            background:
              "linear-gradient(180deg, transparent, var(--brand), transparent)",
          }}
        />

        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-6 py-5">
          <div>
            <p className="font-jakarta text-[11px] font-semibold uppercase tracking-[0.2em] text-fg-brand">
              The quartermaster’s ledger
            </p>
            <h3 className="mt-0.5 font-cinzel text-2xl font-medium text-[#faf2e1]">
              My orders
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 font-jakarta text-xs font-medium text-zinc-200 transition hover:border-brand-border hover:text-fg-brand disabled:opacity-50"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close orders"
              className="grid size-9 cursor-pointer place-items-center rounded-full border border-white/15 bg-white/[0.04] text-zinc-300 transition hover:border-brand-border hover:text-white"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <AnimatePresence mode="wait" initial={false}>
            {view === "loading" && (
              <m.div
                key="loading"
                className="space-y-3"
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                {[0, 1, 2].map((i) => (
                  <m.div
                    key={i}
                    className="h-28 rounded-2xl border border-white/[0.06] bg-white/[0.04]"
                    animate={{ opacity: [0.35, 0.75, 0.35] }}
                    transition={{
                      duration: 1.6,
                      repeat: Infinity,
                      delay: i * 0.18,
                      ease: "easeInOut",
                    }}
                  />
                ))}
                <p className="pt-2 text-center font-jakarta text-xs text-zinc-400">
                  Consulting the ledger…
                </p>
              </m.div>
            )}

            {view === "error" && (
              <m.div
                key="error"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4, ease: EASE }}
                className="flex items-start gap-3 rounded-2xl border border-amber-400/25 bg-[#1b120b] p-4 text-sm text-[#eadbc0]"
              >
                <ShieldAlert
                  size={18}
                  className="mt-0.5 shrink-0 text-amber-300"
                />
                <div>
                  <p className="font-medium text-[#faf2e1]">
                    Ledger unavailable
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    {error}
                  </p>
                </div>
              </m.div>
            )}

            {view === "empty" && (
              <m.div
                key="empty"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45, ease: EASE }}
                className="grid place-items-center gap-3 px-6 py-16 text-center"
              >
                <span className="relative grid size-20 place-items-center">
                  <m.span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border border-dashed border-brand-border/70"
                    animate={{ rotate: 360 }}
                    transition={{
                      duration: 40,
                      ease: "linear",
                      repeat: Infinity,
                    }}
                  />
                  <ScrollText
                    size={26}
                    strokeWidth={1.3}
                    className="text-fg-brand"
                  />
                </span>
                <p className="font-cinzel text-lg text-[#f7f2e7]">
                  No orders yet
                </p>
                <p className="max-w-[28ch] font-jakarta text-xs leading-relaxed text-zinc-400">
                  Your zipper orders will appear here once you place one.
                </p>
              </m.div>
            )}

            {view === "list" && (
              <m.ul
                key="list"
                className="space-y-3"
                variants={stagger}
                initial="hidden"
                animate="show"
                exit={{ opacity: 0 }}
              >
                {orders.map((order) => (
                  <m.li
                    key={order.id}
                    variants={rise}
                    className="rounded-2xl border border-brand-border/50 bg-[#170e0b] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-jakarta text-[11px] text-zinc-400">
                          Order{" "}
                          <span className="font-mono text-zinc-300">
                            {order.id}
                          </span>
                        </p>
                        <span
                          className={cn(
                            "mt-1.5 inline-block rounded-full px-2.5 py-0.5 font-jakarta text-[11px] font-semibold",
                            statusStyle(order.status),
                          )}
                        >
                          {order.status || "Unknown"}
                        </span>
                      </div>
                      <div className="text-right">
                        <div className="font-cinzel text-lg font-semibold tabular-nums text-fg-brand">
                          {order.amount
                            ? `₹${order.amount.toLocaleString("en-IN")}`
                            : "—"}
                        </div>
                        <button
                          type="button"
                          disabled={checkingId === order.id}
                          onClick={() => onCheck(order.id)}
                          className="mt-1 cursor-pointer font-jakarta text-xs font-medium text-[#e6cfab] underline-offset-4 hover:text-fg-brand hover:underline disabled:opacity-50"
                        >
                          {checkingId === order.id
                            ? "Checking…"
                            : "Check status"}
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 border-t border-white/[0.07] pt-3 font-jakarta text-sm font-medium text-[#faf2e1]">
                      {order.title}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 font-jakarta text-xs text-zinc-400">
                      {order.size && <span>Size: {order.size}</span>}
                      <span>Quantity: {order.quantity}</span>
                    </div>

                    {order.payment_url && order.status !== "PAID" && (
                      <a
                        href={order.payment_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-full bg-brand py-2.5 font-jakarta text-sm font-semibold text-brand-on shadow-glow-brand transition hover:bg-brand-hover"
                      >
                        Complete payment
                        <ArrowUpRight size={14} />
                      </a>
                    )}
                  </m.li>
                ))}
              </m.ul>
            )}
          </AnimatePresence>
        </div>
      </m.aside>
    </m.div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                      */
/* -------------------------------------------------------------------------- */

export function MerchandiseExperience() {
  const { user } = useAuth();

  const [size, setSize] = useState("M");
  const [qty, setQty] = useState(1);
  const [checkingOut, setCheckingOut] = useState(false);
  const [chapter, setChapter] = useState<Chapter>("order");
  const chaptersRef = useRef<HTMLDivElement>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const [orders, setOrders] = useState<MerchOrder[]>([]);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [checkingOrderId, setCheckingOrderId] = useState<string | null>(null);

  const [notice, setNotice] = useState<{ id: number; text: string } | null>(
    null,
  );
  const noticeTimerRef = useRef<number | null>(null);
  const noticeIdRef = useRef(0);

  const overlayOpen = ordersOpen || cartOpen;

  /* Hydrate & persist cart safely after mount */
  useEffect(() => {
    const t = window.setTimeout(() => {
      setCart(readStoredCart());
      setCartHydrated(true);
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!cartHydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      /* ignore storage quota or private mode issues */
    }
  }, [cart, cartHydrated]);

  const showNotice = useCallback((text: string, ms = 2800) => {
    noticeIdRef.current += 1;
    setNotice({ id: noticeIdRef.current, text });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, ms);
  }, []);

  useEffect(
    () => () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    },
    [],
  );

  const closeOrders = useCallback(() => setOrdersOpen(false), []);
  const closeCart = useCallback(() => setCartOpen(false), []);

  const fetchOrders = useCallback(async () => {
    if (!user) return;
    setLoadingOrders(true);
    setOrdersError(null);
    setOrders([]);
    try {
      const headers = await getAuthHeaders();
      const { resp, data } = await fetchJson<{
        orders?: Array<{
          id: string;
          paymentStatus?: string;
          paymentUrl?: string;
          item?: { type?: string; size?: string; quantity?: number };
        }>;
        message?: string;
      }>(`${BASE_API_URL}/merch/orders`, { headers });

      if (!resp.ok) {
        setOrdersError(
          data?.message ||
            "The order ledger isn’t connected yet. Your past orders will appear here once it is.",
        );
        return;
      }

      if (data && Array.isArray(data.orders)) {
        setOrders(
          data.orders.map((o) => {
            const isZipper = o.item?.type === PRODUCT.type;
            const qty = o.item?.quantity ?? 1;
            return {
              id: o.id,
              title: isZipper ? PRODUCT.title : "Technika merch",
              status: o.paymentStatus,
              payment_url: o.paymentUrl,
              size: o.item?.size,
              amount: isZipper ? PRODUCT.price * qty : undefined,
              quantity: qty,
            };
          }),
        );
      }
    } catch (err) {
      console.error("Failed to fetch orders", err);
      setOrdersError(
        "Unable to reach the order ledger right now. Please try again shortly.",
      );
    } finally {
      setLoadingOrders(false);
    }
  }, [user]);

  const openOrders = () => {
    setCartOpen(false);
    setOrdersOpen(true);
    void fetchOrders();
  };

  const addToCart = () => {
    const key = `${PRODUCT.id}::${size}`;
    setCart((prev) =>
      prev.some((entry) => entry.key === key)
        ? prev.map((entry) =>
            entry.key === key
              ? { ...entry, quantity: Math.min(10, entry.quantity + qty) }
              : entry,
          )
        : [...prev, { key, productId: PRODUCT.id, size, quantity: qty }],
    );
    showNotice(`Added to cart: ${qty} × size ${size}.`);
  };

  const updateCartQty = useCallback(
    (key: string, qty: number) => {
      if (qty <= 0) {
        setCart((prev) => prev.filter((item) => item.key !== key));
        showNotice("Removed item from cart.");
        return;
      }
      const clamped = Math.max(1, Math.min(10, qty));
      setCart((prev) =>
        prev.map((item) =>
          item.key === key ? { ...item, quantity: clamped } : item,
        ),
      );
    },
    [showNotice],
  );

  const removeFromCart = useCallback((key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    showNotice("Cart cleared.");
  }, [showNotice]);

  const fit = SIZE_CHART.find((row) => row.size === size) ?? SIZE_CHART[1];
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleCheckout = async (
    itemsToBuy: CheckoutItem[],
    fromCart = false,
  ) => {
    if (!SALES_OPEN) {
      showNotice("Checkout isn’t open yet. Your cart is saved on this device.");
      return;
    }
    if (!user) {
      showNotice("Please sign in to complete your purchase.");
      return;
    }
    if (itemsToBuy.length === 0) return;

    const paymentTab = window.open("about:blank", "_blank");
    const closePaymentTab = () => {
      if (paymentTab && !paymentTab.closed) paymentTab.close();
    };
    try {
      if (paymentTab) paymentTab.opener = null;
    } catch {
      /* ignore cross-window restriction */
    }
    const willUseNewTab = Boolean(paymentTab);
    showNotice(
      willUseNewTab
        ? "Preparing your order…"
        : "Popup blocked — continuing payment in this tab…",
    );

    setCheckingOut(true);

    try {
      const headers = await getAuthHeaders();

      let profile: {
        full_name?: string | null;
        phone?: string | null;
        college?: string | null;
      } = {};
      try {
        const client = getSupabase();
        if (client && user.id) {
          const { data } = await client
            .from("profiles")
            .select("full_name, phone, college")
            .eq("id", user.id)
            .maybeSingle();
          if (data) profile = data;
        }
      } catch (e) {
        console.warn("Failed to fetch profile for checkout", e);
      }

      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const fallbackName =
        (typeof meta.full_name === "string" && meta.full_name.trim()) ||
        (typeof meta.display_name === "string" && meta.display_name.trim()) ||
        (typeof meta.name === "string" && meta.name.trim()) ||
        user.email?.split("@")[0] ||
        "Technika User";

      const mappedItems = itemsToBuy.map((entry) => ({
        type: PRODUCT.type,
        quantity: entry.quantity,
        size: entry.size,
      }));

      const payload = {
        name: profile.full_name?.trim() || fallbackName,
        phone:
          profile.phone?.trim() ||
          (typeof meta.phone === "string" ? meta.phone.trim() : "") ||
          "0000000000",
        college:
          profile.college?.trim() ||
          (typeof meta.college === "string" ? meta.college.trim() : "") ||
          "BIT Patna",
        item: mappedItems[0],
        ...(mappedItems.length > 1 ? { items: mappedItems } : {}),
      };

      const { resp, data } = await fetchJson<{
        paymentUrl?: string;
        payment_url?: string;
        message?: string;
      }>(`${BASE_API_URL}/merch/order`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });

      if (!resp.ok) {
        closePaymentTab();
        showNotice(
          data?.message || "Checkout isn’t active yet. Please try again soon.",
          3600,
        );
        return;
      }

      if (fromCart) {
        setCart([]);
        setCartOpen(false);
      }

      const url = data.paymentUrl || data.payment_url;
      if (url) {
        if (willUseNewTab) {
          try {
            if (paymentTab && !paymentTab.closed) {
              paymentTab.location.href = url;
              showNotice("Payment page opened in a new tab.");
              return;
            }
          } catch (e) {
            console.error("Tab redirection failed", e);
            closePaymentTab();
          }
        }
        closePaymentTab();
        window.location.assign(url);
      } else {
        closePaymentTab();
        showNotice(data.message || "Order placed.");
        openOrders();
      }
    } catch (err) {
      closePaymentTab();
      console.error("Booking error:", err);
      showNotice("Unable to start your order right now. Please try again.");
    } finally {
      setCheckingOut(false);
    }
  };

  const checkOrderStatus = async (orderId: string) => {
    setCheckingOrderId(orderId);
    try {
      const headers = await getAuthHeaders();
      const { resp, data } = await fetchJson<{
        status?: string;
        paymentUrl?: string;
        message?: string;
      }>(`${BASE_API_URL}/merch/order/${orderId}`, { headers });

      if (!resp.ok) {
        showNotice(data?.message || "Could not refresh the order status.");
        return;
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: data.status ?? o.status,
                payment_url: data.paymentUrl ?? o.payment_url,
              }
            : o,
        ),
      );
      if (data.status) showNotice(`Order status: ${data.status}`);
    } catch {
      showNotice("Failed to update the order status.");
    } finally {
      setCheckingOrderId(null);
    }
  };

  const buyNow = () =>
    void handleCheckout([{ productId: PRODUCT.id, size, quantity: qty }]);

  /* The chapter crossing the middle of the screen poses the zipper */
  useEffect(() => {
    const host = chaptersRef.current;
    if (!host) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting)
            setChapter((entry.target as HTMLElement).dataset.chapter as Chapter);
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    host
      .querySelectorAll("[data-chapter]")
      .forEach((section) => io.observe(section));
    return () => io.disconnect();
  }, []);

  /* Escape closes the top-most overlay */
  useEffect(() => {
    if (!overlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (ordersOpen) closeOrders();
      else closeCart();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [overlayOpen, ordersOpen, closeOrders, closeCart]);

  /* Page scroll lock. Only <html> is clipped: fixing or clipping <body> would
     detach the sticky stage and make it jump behind the drawer. */
  useEffect(() => {
    if (!overlayOpen) return;
    const docEl = document.documentElement;
    const lenis = (window as unknown as { lenis?: Lenis }).lenis;
    const prev = docEl.style.overflow;
    docEl.style.overflow = "hidden";
    lenis?.stop();
    return () => {
      docEl.style.overflow = prev;
      lenis?.start();
    };
  }, [overlayOpen]);

  /* Stop touch-scrolling the page behind an overlay */
  useEffect(() => {
    if (!overlayOpen) return;
    const onTouchMove = (e: TouchEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest("[data-overlay-panel]"))
        return;
      e.preventDefault();
    };
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => document.removeEventListener("touchmove", onTouchMove);
  }, [overlayOpen]);

  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <div
          className="relative isolate min-h-screen overflow-x-clip bg-[#07050a] text-[#f4ebd6]"
        >
          <MerchBackdrop frozen={overlayOpen} />

          <div
            ref={chaptersRef}
            className="relative z-10 mx-auto grid max-w-7xl px-5 pb-24 pt-20 sm:px-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-x-16 lg:pb-0 lg:pt-0"
          >
            <div className="h-[46svh] min-h-[330px] lg:sticky lg:top-0 lg:col-start-2 lg:row-start-1 lg:h-screen lg:pt-[72px]">
              <div className="relative h-full">
                <ZipTrack target={chaptersRef} />
                <ZipperStage chapter={chapter} paused={overlayOpen} />
              </div>
            </div>

            <div className="relative lg:col-start-1 lg:row-start-1">
              {/* keeps text clear of the backdrop's candles and snow */}
              <div
                aria-hidden="true"
                className="absolute -inset-x-8 inset-y-0 -z-10 lg:-left-[50vw]"
                style={{
                  backgroundImage:
                    "linear-gradient(90deg, rgba(7,5,10,0.8) 72%, transparent)",
                  maskImage:
                    "linear-gradient(180deg, transparent, #000 160px, #000 calc(100% - 160px), transparent)",
                }}
              />
              <section
                data-chapter="order"
                aria-label="Order the Technika Zipper"
                className="flex flex-col justify-center pb-12 pt-6 lg:min-h-screen lg:pb-10 lg:pt-28"
              >
                <BrowserNotice />
                <m.div variants={stagger} initial="hidden" animate="show">
                  <m.h1
                    variants={rise}
                    className="font-harryp text-6xl leading-[0.95] text-fg-brand [text-shadow:0_0_34px_color-mix(in_srgb,var(--brand)_45%,transparent)] sm:text-7xl xl:text-8xl"
                  >
                    {PRODUCT.title}
                  </m.h1>
                  <m.p
                    variants={rise}
                    className="mt-4 max-w-[32ch] font-serif text-xl italic leading-snug text-[#eadbc0] sm:text-2xl"
                  >
                    The official Technika ’27 jacket. Crest on the chest, BIT
                    Mesra across the back.
                  </m.p>
                  <m.p
                    variants={rise}
                    className="mt-6 font-cinzel text-4xl font-semibold tabular-nums text-[#faf2e1]"
                  >
                    {rupees(PRODUCT.price)}
                  </m.p>

                  <m.div variants={rise} className="mt-7 max-w-md">
                    <p className="mb-3 font-jakarta text-sm font-semibold text-[#faf2e1]">
                      Size
                    </p>
                    <SizeChips value={size} onChange={setSize} />
                    <p
                      aria-live="polite"
                      className="mt-3 font-jakarta text-sm tabular-nums text-[#d9c9a3]"
                    >
                      {fit.chest}″ chest, {fit.length}″ length, {fit.sleeve}″
                      sleeve
                    </p>
                  </m.div>

                  <m.div
                    variants={rise}
                    className="mt-7 flex max-w-md items-center gap-3"
                  >
                    <QtyStepper label="Quantity" value={qty} onChange={setQty} />
                    <m.button
                      type="button"
                      onClick={addToCart}
                      whileTap={{ scale: 0.97 }}
                      className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-brand px-5 font-jakarta text-sm font-semibold text-brand-on shadow-glow-brand transition-colors hover:bg-brand-hover"
                    >
                      <ShoppingBag size={16} />
                      Add to cart
                    </m.button>
                  </m.div>

                  <m.div variants={rise} className="mt-4 max-w-md">
                    {SALES_OPEN ? (
                      <button
                        type="button"
                        disabled={checkingOut}
                        onClick={buyNow}
                        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-white/25 bg-black/40 font-jakarta text-sm font-semibold text-[#faf2e1] transition-colors hover:border-brand hover:text-fg-brand disabled:opacity-50"
                      >
                        {checkingOut ? "Preparing order…" : "Buy now"}
                        <ArrowUpRight size={16} />
                      </button>
                    ) : (
                      <p className="font-jakarta text-sm leading-relaxed text-[#d9c9a3]">
                        Checkout opens soon. Your cart stays saved on this
                        device.
                      </p>
                    )}
                    {user && (
                      <button
                        type="button"
                        onClick={openOrders}
                        className="mt-3 inline-flex min-h-9 items-center gap-2 font-jakarta text-sm font-semibold text-fg-brand underline-offset-4 hover:underline"
                      >
                        <ScrollText size={15} />
                        My orders
                      </button>
                    )}
                  </m.div>
                </m.div>
              </section>

              <Detail
                chapter="crest"
                title="Crest on the chest"
                image={{
                  src: "/images/merch_front.png",
                  alt: "Technika ’27 crest printed on the chest",
                  className: "origin-[62%_28%] scale-[2.4]",
                }}
              >
                The Technika ’27 seal, printed in white over the heart: an atom
                inside a gear, framed by laurels.
              </Detail>

              <Detail
                chapter="back"
                title="Campus on your back"
                image={{
                  src: "/images/merch_back.png",
                  alt: "BIT Mesra campus print across the back",
                  className: "scale-110",
                }}
              >
                BIT Mesra in tall block letters, with the institute building below and
                a red ribbon running through the letters.
              </Detail>

              <section
                data-chapter="fit"
                className="flex flex-col justify-center py-12 lg:min-h-screen lg:py-24"
              >
                <h2 className="font-harryp text-5xl leading-none text-fg-brand sm:text-6xl">
                  Find your fit
                </h2>
                <p className="mt-4 font-serif text-xl text-[#eadbc0]">
                  All measurements in inches.
                </p>
                <SizeTable selected={size} />
                <div className="mt-7 max-w-md">
                  <SizeChips value={size} onChange={setSize} name="fit-size" />
                  <button
                    type="button"
                    onClick={addToCart}
                    className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand px-5 font-jakarta text-sm font-semibold text-brand-on shadow-glow-brand transition-colors hover:bg-brand-hover"
                  >
                    <ShoppingBag size={16} />
                    Add size {size} to cart
                  </button>
                </div>
              </section>
            </div>
          </div>

          {/* Shopping cart drawer */}
          <AnimatePresence>
            {cartOpen && (
              <CartDrawer
                key="cart"
                items={cart}
                busy={checkingOut}
                onClose={closeCart}
                onUpdateQty={updateCartQty}
                onRemove={removeFromCart}
                onClear={clearCart}
                onCheckout={() =>
                  void handleCheckout(
                    cart.map(({ productId, size, quantity }) => ({
                      productId,
                      size,
                      quantity,
                    })),
                    true,
                  )
                }
              />
            )}
          </AnimatePresence>

          {/* Orders drawer */}
          <AnimatePresence>
            {ordersOpen && (
              <OrdersDrawer
                key="orders"
                orders={orders}
                loading={loadingOrders}
                error={ordersError}
                checkingId={checkingOrderId}
                onClose={closeOrders}
                onRefresh={() => void fetchOrders()}
                onCheck={(id) => void checkOrderStatus(id)}
              />
            )}
          </AnimatePresence>

          {/* Sticky top-right Cart trigger below the navbar */}
          <AnimatePresence>
            {!overlayOpen && (
              <m.div
                key="floating-cart"
                initial={{ opacity: 0, y: -12, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.94 }}
                transition={{ duration: 0.3, ease: EASE }}
                className="fixed right-4 top-[68px] z-40 sm:right-6 sm:top-[76px] lg:right-8 lg:top-[84px]"
              >
                <m.button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  whileHover={{ y: -1, scale: 1.02 }}
                  whileTap={{ scale: 0.95 }}
                  aria-label={`Open shopping cart${cartCount > 0 ? ` (${cartCount} items)` : ""}`}
                  className="inline-flex cursor-pointer items-center gap-2.5 rounded-full border border-brand-border/85 bg-[#140d09]/95 px-4 py-2.5 font-jakarta text-xs font-semibold uppercase tracking-[0.14em] text-[#faf2e1] shadow-[0_14px_38px_-10px_rgba(0,0,0,0.9),0_0_20px_-10px_var(--brand)] backdrop-blur-md transition-colors hover:border-brand hover:bg-[#1e130d]"
                >
                  <ShoppingBag size={15} className="text-fg-brand" />
                  <span>Cart</span>
                  <AnimatePresence>
                    {cartCount > 0 && (
                      <m.span
                        key={cartCount}
                        initial={{ scale: 0.4, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.4, opacity: 0 }}
                        transition={{
                          type: "spring",
                          stiffness: 480,
                          damping: 22,
                        }}
                        className="grid min-w-5 place-items-center rounded-full bg-brand px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-brand-on"
                      >
                        {cartCount}
                      </m.span>
                    )}
                  </AnimatePresence>
                </m.button>
              </m.div>
            )}
          </AnimatePresence>

          {/* Toast */}
          <div className="pointer-events-none fixed inset-x-0 bottom-8 z-[60] flex justify-center px-4 sm:bottom-10">
            <AnimatePresence mode="wait">
              {notice && (
                <m.div
                  key={notice.id}
                  role="status"
                  aria-live="polite"
                  initial={{ opacity: 0, y: 24, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 12, scale: 0.98 }}
                  transition={{ duration: 0.35, ease: EASE }}
                  className="pointer-events-auto flex max-w-[92vw] items-center gap-3 rounded-full border border-brand-border bg-[#130c08] px-5 py-2.5 font-jakarta text-xs font-medium text-[#faf2e1] shadow-[0_16px_45px_rgba(0,0,0,0.85)] sm:text-sm"
                >
                  <Sparkles size={14} className="shrink-0 text-fg-brand" />
                  <span>{notice.text}</span>
                </m.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}

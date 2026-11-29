/**
 * "Spell cast" click effect for CTA buttons: a ripple inside the button,
 * a glow pulse, and house-coloured sparks bursting from the click point.
 * Pure DOM + Web Animations API; elements remove themselves when done.
 */
export function spellBurst(e: React.MouseEvent<HTMLElement>) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const btn = e.currentTarget;
  const rect = btn.getBoundingClientRect();
  // Keyboard "clicks" have no pointer position, so fall back to the centre.
  const x = e.clientX || rect.left + rect.width / 2;
  const y = e.clientY || rect.top + rect.height / 2;

  // 1. Ripple inside the button (button is overflow-hidden + relative)
  const size = Math.max(rect.width, rect.height) * 2.2;
  const ripple = document.createElement("span");
  Object.assign(ripple.style, {
    position: "absolute",
    left: `${x - rect.left - size / 2}px`,
    top: `${y - rect.top - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "50%",
    pointerEvents: "none",
    background:
      "radial-gradient(circle, rgba(255,255,255,0.55) 0%, var(--brand) 35%, transparent 70%)",
    mixBlendMode: "screen",
  });
  btn.appendChild(ripple);
  ripple
    .animate(
      [
        { transform: "scale(0)", opacity: 0.9 },
        { transform: "scale(1)", opacity: 0 },
      ],
      { duration: 650, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    )
    .finished.then(() => ripple.remove());

  // 2. Glow pulse around the button
  btn.animate(
    [
      { boxShadow: "0 0 0 0 var(--brand)" },
      { boxShadow: "0 0 28px 6px var(--brand)", offset: 0.25 },
      { boxShadow: "0 0 0 0 transparent" },
    ],
    { duration: 700, easing: "ease-out" },
  );

  // 3. Sparks flying out (fixed layer so the button's overflow doesn't clip them)
  const count = 18;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const dist = 40 + Math.random() * 60;
    const s = 3 + Math.random() * 4;
    const spark = document.createElement("span");
    Object.assign(spark.style, {
      position: "fixed",
      left: `${x - s / 2}px`,
      top: `${y - s / 2}px`,
      width: `${s}px`,
      height: `${s}px`,
      borderRadius: "50%",
      pointerEvents: "none",
      zIndex: "9999",
      background: i % 3 === 0 ? "#fff6d5" : "var(--brand)",
      boxShadow: "0 0 8px 2px var(--brand)",
    });
    document.body.appendChild(spark);
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    spark
      .animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          {
            // slight gravity: sparks drift down as they fade
            transform: `translate(${dx}px, ${dy + 18}px) scale(0.2)`,
            opacity: 0,
          },
        ],
        {
          duration: 550 + Math.random() * 350,
          easing: "cubic-bezier(0.2, 0.8, 0.3, 1)",
        },
      )
      .finished.then(() => spark.remove());
  }
}

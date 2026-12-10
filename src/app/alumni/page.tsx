import { Award, Flame, LockKeyhole, Sparkles } from "lucide-react";
import { createPageMetadata } from "@/lib/seo";
import { BreadcrumbsSchema } from "@/components/structured-data";
import { BackLink } from "@/components/coming-soon";
import { AlumniDesk } from "@/components/Desk";
import { Ink, Rise, Sheet, Stage } from "@/components/Ink";

export const metadata = createPageMetadata("/alumni");

const HAND = "font-[family-name:var(--font-hand)]";

const memories = [
  {
    numeral: "I",
    title: "The Goblet of Silicon",
    type: "Ingenuity Preserved",
    description:
      "The late nights, the first working prototype, and the cheers when everything finally clicked.",
    Icon: Flame,
  },
  {
    numeral: "II",
    title: "The Celestial Foundry",
    type: "Possibility Remembered",
    description:
      "Ideas that took flight, friendships forged under deadlines, and ambition that stayed sharp.",
    Icon: Sparkles,
  },
  {
    numeral: "III",
    title: "The Alchemical Spark",
    type: "Creativity Immortalised",
    description:
      "Stage moments, late-hour sprints, and breakthroughs that turned a festival into a legacy.",
    Icon: Award,
  },
] as const;

export default function AlumniPage() {
  return (
    <Stage mist>
      <BreadcrumbsSchema path="/alumni" />
      <AlumniDesk />

      {/* Pensieve Archive */}
      <section
        id="memories"
        aria-labelledby="memories-heading"
        className="mx-auto mt-16 max-w-6xl px-5 sm:mt-24 sm:px-8"
      >
        <div className="flex flex-col justify-between gap-4 border-t border-white/[0.08] pt-10 md:flex-row md:items-end">
          <div>
            <p className="font-jakarta text-[11px] font-semibold uppercase tracking-[0.26em] text-fg-brand">
              The Pensieve · Alumni Archive
            </p>
            <h2
              id="memories-heading"
              className="mt-2 font-cinzel text-[clamp(1.75rem,3.4vw,2.75rem)] font-medium leading-[1.14] text-[#f7f2e7]"
            >
              Some memories{" "}
              <span className="font-serif italic font-medium text-fg-brand">
                never lose their magic.
              </span>
            </h2>
          </div>

          <Ink
            as="p"
            delay={0.2}
            className="max-w-sm font-jakarta text-[14px] leading-relaxed text-zinc-400"
          >
            Stories and snapshots from earlier Technika editions, preserved for
            returning batches.
          </Ink>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {memories.map(({ numeral, title, type, description, Icon }, i) => (
            <Rise key={title} delay={i * 0.07}>
              <article className="group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0a0c14]/85 p-6 backdrop-blur-[3px] transition-all duration-300 hover:-translate-y-1 hover:border-brand-border hover:shadow-[0_18px_40px_-24px_var(--brand)] sm:p-7">
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-8 top-0 h-px opacity-65 transition-opacity group-hover:opacity-100"
                  style={{
                    background:
                      "linear-gradient(90deg, transparent, var(--brand), transparent)",
                  }}
                />

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-cinzel text-xs font-semibold tracking-[0.22em] text-zinc-500 transition-colors group-hover:text-zinc-300">
                      FOLIO {numeral}
                    </span>
                    <span className="flex size-10 items-center justify-center rounded-full border border-brand-border bg-brand-soft text-fg-brand transition-transform duration-300 group-hover:scale-105">
                      <Icon size={17} strokeWidth={1.4} aria-hidden />
                    </span>
                  </div>

                  <p className="mt-5 font-jakarta text-[10.5px] font-semibold uppercase tracking-[0.22em] text-fg-brand">
                    {type}
                  </p>
                  <h3 className="mt-1.5 font-cinzel text-xl font-medium tracking-[0.015em] text-[#f5efe2]">
                    {title}
                  </h3>
                  <p className="mt-2.5 font-jakarta text-[13.5px] leading-[1.68] text-zinc-400">
                    {description}
                  </p>
                </div>

                <div className="mt-5 flex items-center gap-2 border-t border-white/[0.07] pt-3.5 font-jakarta text-[10.5px] font-medium uppercase tracking-[0.14em] text-zinc-500">
                  <LockKeyhole size={12} className="text-fg-brand" />
                  <span>Archive sealed · Opening soon</span>
                </div>
              </article>
            </Rise>
          ))}
        </div>
      </section>

      {/* Legacy ledger on torn, scorched parchment */}
      <section className="mx-auto mt-16 max-w-2xl px-5 pb-24 sm:mt-24 sm:px-6">
        {/* generous padding keeps every line well clear of the torn edge */}
        <Sheet className="p-8 text-center text-[#eadbc0] sm:p-12">
          <span aria-hidden className="text-3xl text-[#f0dab4]">
            ✧
          </span>
          <Ink
            as="h2"
            className={`${HAND} mt-2 text-5xl font-bold leading-none text-[#faf2e1] sm:text-6xl`}
          >
            Old friends. New chapters.
          </Ink>
          <Ink
            as="p"
            delay={0.3}
            className={`${HAND} mx-auto mt-4 max-w-md text-[1.65rem] font-semibold leading-snug text-[#eadbc0]`}
          >
            Reunions, mentorship sessions, and a celebration of the builders
            behind Technika are taking shape. Your chapter is far from over.
          </Ink>
          <div className="mt-7 [&_a]:!font-semibold [&_a]:!text-[#f2ddb8] hover:[&_a]:!text-white">
            <BackLink />
          </div>
        </Sheet>
      </section>
    </Stage>
  );
}

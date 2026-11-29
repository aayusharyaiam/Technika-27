import { redirect } from "next/navigation";

// Redirect to register/signup page
export default function RegistrationsPage() {
  redirect("/register");
}

/*
// ORIGINAL CODE - Commented out
import { createPageMetadata } from "@/lib/seo";
import { BreadcrumbsSchema } from "@/components/structured-data";
import Image from "next/image";
import { LockKeyhole, Shield, Sparkles } from "lucide-react";
import {
  BackLink,
  CalendarButton,
  Countdown,
  SoonBadge,
} from "@/components/coming-soon";
import { Divider, Eyebrow } from "@/components/ornaments";
import { Reveal } from "@/components/reveal";
import { houses } from "@/lib/festival";

export const metadata = createPageMetadata("/registrations");

export default function RegistrationsPage() {
<<<<<<< HEAD
  return (
    <div className="inner-page registration-page">
      <BreadcrumbsSchema path="/registrations" />
      <div className="inner-backdrop">
        <Image
          src="/images/great-hall-1.webp"
          fill
          sizes="100vw"
          alt=""
          priority
        />
      </div>
      <div className="shell">
        <Reveal className="inner-hero centered">
          <Eyebrow>Technika ’27 registrations at BIT Patna</Eyebrow>
          <h1>
            The registration gates
            <br />
            will soon <em>unseal.</em>
          </h1>
          <p>
            Choose your competition track, gather your team, and prepare for a
            festival of technology and creativity.
            <br className="desktop-break" /> Registration details will be
            published here when the portal opens.
          </p>
          <SoonBadge>Registrations coming soon</SoonBadge>
        </Reveal>
        <Reveal className="registration-clock">
          <Countdown />
          <div className="sorting-quote">
            <Sparkles size={20} />
            <blockquote>
              “It is our choices that show what we truly are,
              <br />
              far more than our abilities.”
              <cite>Choose your quest. Find your house.</cite>
            </blockquote>
          </div>
        </Reveal>
        <section className="houses-section" id="houses">
          <Reveal className="section-heading-row">
            <div>
              <Eyebrow>House guild alignments</Eyebrow>
              <h2>
                Four houses. <em>One extraordinary journey.</em>
              </h2>
            </div>
            <p>
              Different strengths. A shared spirit.
              <br />
              Which hall will claim you?
            </p>
          </Reveal>
          <div className="house-grid">
            {houses.map((house, i) => (
              <Reveal delay={i * 0.08} key={house.name}>
                <article
                  className="house-card border-brand-border bg-surface text-fg"
                  data-theme={house.theme}
                >
                  <span className="house-watermark text-fg-brand">
                    {house.rune}
                  </span>
                  <div className="house-seal border-brand-border text-fg-brand">
                    <Shield size={22} strokeWidth={1.25} />
                    <b>{house.rune}</b>
                  </div>
                  <span className="house-track text-fg-brand">
                    {house.track}
                  </span>
                  <h3 className="text-fg-strong">House {house.name}</h3>
                  <h4 className="text-fg-brand">{house.title}</h4>
                  <p className="text-fg-muted">{house.description}</p>
                  <span className="house-locked text-fg-subtle">
                    <LockKeyhole size={11} />
                    Gate sealed
                  </span>
                </article>
              </Reveal>
            ))}
          </div>
        </section>
        <Reveal className="sealed-notice">
          <div className="notice-seal">
            <LockKeyhole size={23} />
          </div>
          <h2>
            Your invitation is <em>being written.</em>
          </h2>
          <p>
            Event passes, competition details, and the registration portal will
            appear here when the gates open. Until then, keep these three days
            free for a little magic.
          </p>
          <CalendarButton />
          <Divider />
          <BackLink />
        </Reveal>
        <section className="faq-section">
          <Reveal>
            <Eyebrow>Tomes of inquiry</Eyebrow>
            <h2>
              A few answers <em>before the adventure.</em>
            </h2>
            <div className="faq-list">
              <details>
                <summary>Who can take part in Technika ’27?</summary>
                <p>
                  Technika brings together college students, creators, and
                  technology enthusiasts. Event-specific eligibility will be
                  published with the final registration information.
                </p>
              </details>
              <details>
                <summary>Can students from other colleges attend?</summary>
                <p>
                  The delegate portal is being prepared for visiting college
                  contingents. College participation, team rules, and pass
                  details will be announced when registrations open.
                </p>
              </details>
              <details>
                <summary>When will the full programme be announced?</summary>
                <p>
                  The final programme and registration dates are coming soon.
                  The January 8–10 timeline on the home page is an illustrative
                  preview.
                </p>
              </details>
              <details>
                <summary>Will accommodation be available?</summary>
                <p>
                  Accommodation arrangements and availability for outstation
                  students will be announced on the delegate page alongside the
                  final festival information.
                </p>
              </details>
            </div>
          </Reveal>
        </section>
      </div>
    </div>
  );
=======
  return <div className="inner-page registration-page"><BreadcrumbsSchema path="/registrations" /><div className="inner-backdrop"><Image src="/images/great-hall-1.webp" fill sizes="100vw" alt="" priority /></div><div className="shell">
    <Reveal className="inner-hero centered"><Eyebrow>Technika '27 registrations at BIT Patna</Eyebrow><h1>The registration gates<br />will soon <em>unseal.</em></h1><p>Choose your competition track, gather your team, and prepare for a festival of technology and creativity.<br className="desktop-break" /> Registration details will be published here when the portal opens.</p><SoonBadge>Registrations coming soon</SoonBadge></Reveal>
    <Reveal className="registration-clock"><Countdown /><div className="sorting-quote"><Sparkles size={20} /><blockquote>"It is our choices that show what we truly are,<br />far more than our abilities."<cite>Choose your quest. Find your house.</cite></blockquote></div></Reveal>
     <section className="houses-section" id="houses"><Reveal className="section-heading-row"><div><Eyebrow>House guild alignments</Eyebrow><h2>Four houses. <em>One extraordinary journey.</em></h2></div><p>Different strengths. A shared spirit.<br />Which hall will claim you?</p></Reveal><div className="house-grid">{houses.map((house, i) => <Reveal delay={i * .08} key={house.name}><article className="house-card border-brand-border bg-surface text-fg" data-theme={house.theme}><span className="house-watermark text-fg-brand">{house.rune}</span><div className="house-seal border-brand-border text-fg-brand"><Shield size={22} strokeWidth={1.25} /><b>{house.rune}</b></div><span className="house-track text-fg-brand">{house.track}</span><h3 className="text-fg-strong">House {house.name}</h3><h4 className="text-fg-brand">{house.title}</h4><p className="text-fg-muted">{house.description}</p><span className="house-locked text-fg-subtle"><LockKeyhole size={11} />Gate sealed</span></article></Reveal>)}</div></section>
    <Reveal className="sealed-notice"><div className="notice-seal"><LockKeyhole size={23} /></div><h2>Your invitation is <em>being written.</em></h2><p>Event passes, competition details, and the registration portal will appear here when the gates open. Until then, keep these three days free for a little magic.</p><CalendarButton /><Divider /><BackLink /></Reveal>
    <section className="faq-section"><Reveal><Eyebrow>Tomes of inquiry</Eyebrow><h2>A few answers <em>before the adventure.</em></h2><div className="faq-list"><details><summary>Who can take part in Technika '27?</summary><p>Technika brings together college students, creators, and technology enthusiasts. Event-specific eligibility will be published with the final registration information.</p></details><details><summary>Can students from other colleges attend?</summary><p>The delegate portal is being prepared for visiting college contingents. College participation, team rules, and pass details will be announced when registrations open.</p></details><details><summary>When will the full programme be announced?</summary><p>The final programme and registration dates are coming soon. The January 8–10 timeline on the home page is an illustrative preview.</p></details><details><summary>Will accommodation be available?</summary><p>Accommodation arrangements and availability for outstation students will be announced on the delegate page alongside the final festival information.</p></details></div></Reveal></section>
  </div></div>;
>>>>>>> 7093e341eb4e37ec95782b499729a5bf32079ef2
}
*/

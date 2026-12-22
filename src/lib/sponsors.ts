import { festival } from "./festival";
import { festivalContact } from "./festival-contact";

export interface FestivalSponsor {
  id: string;
  name: string;
  tier: string;
  tagline: string;
  href?: string;
}

export interface SponsorHeadlineItem {
  id: string;
  kicker: string;
  headline: string;
  detail: string;
  href?: string;
  ctaLabel?: string;
}

/**
 * Add confirmed Technika '27 sponsors here. As soon as one or more entries
 * exist, the rotating Smart Board headline banner automatically spotlights them.
 */
export const sponsors: FestivalSponsor[] = [];

const fallbackHeadlines: SponsorHeadlineItem[] = [
  {
    id: "host-institute",
    kicker: "Presented By",
    headline: "Birla Institute of Technology, Patna",
    detail: `${festival.dateLabel} · Official Techno-Cultural Chronicle`,
    href: "/#campus",
    ctaLabel: "About BIT Patna",
  },
  {
    id: "patronage-open",
    kicker: "Patronage & Sponsorship",
    headline: "Title, Track & Arena Partnerships Open",
    detail: `Connect with 2,000+ innovators from 30+ colleges · ${festivalContact.email}`,
    href: "/contact",
    ctaLabel: "Partner with us",
  },
  {
    id: "triwizard-scale",
    kicker: "The Triwizard Arena",
    headline: "38 Competitions Across Engineering, Culture & Esports",
    detail: "24-hour Hackathon, Robotics Combat, Cultural Stage & Live LAN Arena",
    href: "/events",
    ctaLabel: "View all trials",
  },
  {
    id: "delegate-enclave",
    kicker: "Outstation Contingents",
    headline: "Delegate Enclave & Campus Guest Quarters",
    detail: "Inter-college passes, contingent rooms, and hospitality at BIT Patna",
    href: "/delegate",
    ctaLabel: "Delegate enclave",
  },
];

export function getRotatingSponsorHeadlines(): SponsorHeadlineItem[] {
  if (sponsors.length > 0) {
    return sponsors.map((s) => ({
      id: s.id,
      kicker: s.tier,
      headline: s.name,
      detail: s.tagline,
      href: s.href ?? "/contact",
      ctaLabel: s.href ? "Visit partner" : "Sponsorship desk",
    }));
  }
  return fallbackHeadlines;
}

export type HouseKey = "gryffindor" | "hufflepuff" | "ravenclaw" | "slytherin";

/** Add a new kind here, then give it an icon in `SOCIAL_META` (developer-card.tsx). */
export type SocialKind =
  | "github"
  | "linkedin"
  | "instagram"
  | "portfolio"
  | "email"
  | "other";

export type DeveloperSocial = {
  kind: SocialKind;
  /** Full URL. For `email` you can pass the bare address, `mailto:` is added for you. */
  href: string;
};

export type Developer = {
  slug: string;
  name: string;
  /** Path inside /public, e.g. "/images/devs/virat.webp". An initials avatar shows if it is missing or fails to load. */
  photo?: string;
  /** What they built on the site: "Frontend", "Backend", "UI/UX", "DevOps"... Each one becomes a tag and a commit line. */
  contribution: string[];
  branch: string;
  /** Free text, e.g. "3rd Year" or "Batch of 2026". */
  year: string;
  /** Optional. Colours that one card with their house palette instead of the site's current house. */
  house?: HouseKey;
  /** Optional. Typed out on the back of the card. */
  bio?: string;
  /** Any mix, any order. Only the ones a person has are shown. */
  socials: DeveloperSocial[];
};

/* ───────────────────────────────────────────────────────────────
 * PLACEHOLDER DATA. Replace with the real team.
 * ─────────────────────────────────────────────────────────────── */
export const developers: Developer[] = [
  {
    slug: "virxt-19",
    name: "Virat",
    photo: "/images/devs/virat.webp",
    contribution: ["Frontend", "Animations", "UI/UX", "Backend"],
    branch: "AI&ML",
    year: "2nd Year",
    house: "hufflepuff",
    bio: "Turns Figma spells into pixel-perfect React. Believes 60fps is the minimum.",
    socials: [
      { kind: "github", href: "https://github.com/Virxt-18" },
      {
        kind: "linkedin",
        href: "https://www.linkedin.com/in/virat-m-62a710390/",
      },
      { kind: "instagram", href: "https://instagram.com/vir_x_t" },
      { kind: "email", href: "demonvirat1980@gmail.com" },
    ],
  },
  {
    slug: "kk-jha",
    name: "Krishankant Jha",
    photo: "/images/devs/kk.webp",
    contribution: ["Backend", "Database", "Frontend"],
    branch: "CSE",
    year: "2nd Year",
    house: "slytherin",
    bio: "Keeps every request, row and rate limit in line. Sleeps well because of migrations.",
    socials: [
      { kind: "github", href: "https://github.com/KK301-DEBUG" },
      {
        kind: "linkedin",
        href: "https://www.linkedin.com/in/krishankant-jha-kk00001?utm_source=share_via&utm_content=profile&utm_medium=member_android",
      },
      {
        kind: "instagram",
        href: "https://www.instagram.com/thek.krisshhh?jplx=ZDNlZDc0MzIxNw==",
      },
    ],
  },
  {
    slug: "aditya-shrivastava",
    name: "Aditya Shrivastava",
    photo: "/images/devs/aditya.webp",
    contribution: ["QA", "Design System"],
    branch: "CSE",
    year: "2nd Year",
    house: "ravenclaw",
    bio: "Draws the castle before anyone writes a line of code, then argues about the spacing.",
    socials: [
      {
        kind: "instagram",
        href: "https://www.instagram.com/aditya_shrivastava_21_/",
      },
    ],
  },
];

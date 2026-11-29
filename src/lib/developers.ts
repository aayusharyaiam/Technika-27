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
  /** Path inside /public, e.g. "/devs/aarav-sharma.jpg". An initials avatar shows if it is missing or fails to load. */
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
    slug: "aarav-sharma",
    name: "Aarav Sharma",
    photo: "/devs/aarav-sharma.jpg",
    contribution: ["Frontend", "Animations"],
    branch: "CSE",
    year: "3rd Year",
    house: "gryffindor",
    bio: "Turns Figma spells into pixel-perfect React. Believes 60fps is the minimum.",
    socials: [
      { kind: "github", href: "https://github.com/aarav-sharma" },
      { kind: "linkedin", href: "https://linkedin.com/in/aarav-sharma" },
      { kind: "instagram", href: "https://instagram.com/aarav.sharma" },
      { kind: "portfolio", href: "https://aarav.dev" },
      { kind: "email", href: "aarav@example.com" },
    ],
  },
  {
    slug: "ananya-singh",
    name: "Ananya Singh",
    photo: "/devs/ananya-singh.jpg",
    contribution: ["Backend", "Database"],
    branch: "IT",
    year: "3rd Year",
    house: "slytherin",
    bio: "Keeps every request, row and rate limit in line. Sleeps well because of migrations.",
    socials: [
      { kind: "github", href: "https://github.com/ananya-singh" },
      { kind: "linkedin", href: "https://linkedin.com/in/ananya-singh" },
      { kind: "email", href: "ananya@example.com" },
    ],
  },
  {
    slug: "rohan-verma",
    name: "Rohan Verma",
    photo: "/devs/rohan-verma.jpg",
    contribution: ["UI/UX", "Design System"],
    branch: "ECE",
    year: "4th Year",
    house: "ravenclaw",
    bio: "Draws the castle before anyone writes a line of code, then argues about the spacing.",
    socials: [
      { kind: "linkedin", href: "https://linkedin.com/in/rohan-verma" },
      { kind: "instagram", href: "https://instagram.com/rohan.designs" },
      { kind: "portfolio", href: "https://rohan.design" },
    ],
  },
  {
    slug: "priya-kumari",
    name: "Priya Kumari",
    photo: "/devs/priya-kumari.jpg",
    contribution: ["Frontend", "SEO"],
    branch: "CSE",
    year: "2nd Year",
    house: "hufflepuff",
    bio: "Makes pages load fast enough that even Peeves gives up waiting.",
    socials: [
      { kind: "github", href: "https://github.com/priya-kumari" },
      { kind: "linkedin", href: "https://linkedin.com/in/priya-kumari" },
      { kind: "email", href: "priya@example.com" },
    ],
  },
  {
    slug: "kabir-anand",
    name: "Kabir Anand",
    photo: "/devs/kabir-anand.jpg",
    contribution: ["DevOps", "Backend"],
    branch: "CSE (AI/ML)",
    year: "4th Year",
    socials: [
      { kind: "github", href: "https://github.com/kabir-anand" },
      { kind: "linkedin", href: "https://linkedin.com/in/kabir-anand" },
    ],
  },
  {
    slug: "ishita-raj",
    name: "Ishita Raj",
    photo: "/devs/ishita-raj.jpg",
    contribution: ["Content", "QA"],
    branch: "ME",
    year: "2nd Year",
    house: "ravenclaw",
    bio: "Reads every page twice, breaks it once, and files the bug with screenshots.",
    socials: [
      { kind: "instagram", href: "https://instagram.com/ishita.raj" },
      { kind: "linkedin", href: "https://linkedin.com/in/ishita-raj" },
      { kind: "portfolio", href: "https://ishita.page" },
    ],
  },
];

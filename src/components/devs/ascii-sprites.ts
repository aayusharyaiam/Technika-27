/**
 * Everything the background canvas draws that isn't procedural noise.
 * `art` keeps backslashes literal, so the drawings below can be edited as plain text.
 * Spaces are transparent. A sprite with several frames animates at `fps`.
 */
const art = (s: TemplateStringsArray) =>
  (s.raw[0] ?? "").replace(/^\n/, "").replace(/\n$/, "").split("\n");

export type SpriteDef = {
  id: string;
  frames: string[][];
  fps: number;
  width: number;
  height: number;
  /** Scroll parallax. 0.2 drifts slowly (far away), 0.7 follows the page more closely. */
  depth: number;
  /** How far it wanders on its own, in cells. */
  roam: number;
  /** How strongly it flinches away from the cursor or a finger, in cells. */
  shy: number;
};

function sprite(
  id: string,
  frames: string[][],
  o: { depth: number; fps?: number; roam?: number; shy?: number },
): SpriteDef {
  return {
    id,
    frames,
    fps: o.fps ?? 1,
    width: Math.max(...frames.flat().map((l) => l.length)),
    height: Math.max(...frames.map((f) => f.length)),
    depth: o.depth,
    roam: o.roam ?? 0,
    shy: o.shy ?? 2.5,
  };
}

const SNITCH_UP = art`
\\\         ///
 \\\  .-.  ///
  \\\( o )///
      '-'
`;

const SNITCH_DOWN = art`

      .-.
~~~~~( o )~~~~~
 ///  '-'  \\\
///         \\\
`;

const BOLT = art`
        ,/
      ,'/
    ,' /
  ,'  /_____,
.'____    ,'
     /  ,'
    / ,'
   /,'
  /'
`;

const HALLOWS = art`
           ^
          /|\
         / | \
        /  |  \
       / .-|-. \
      /.'  |  '.\
     /(    |    )\
    /(     |     )\
   /  (    |    )  \
  /    '.  |  .'    \
 /       '-|-'       \
/__________|__________\
`;

const OWL_OPEN = art`
   ,_,
  (O,O)
  (   )
  -"-"-
`;

const OWL_BLINK = art`
   ,_,
  (-,-)
  (   )
  -"-"-
`;

const WAND_A = art`
         \ | /
       -- (*) --
         / | \
        /
       /
      /
     /
    /
   ==
`;

const WAND_B = art`
         . | .
       -- (+) --
         ' | '
        /
       /
      /
     /
    /
   ==
`;

const HAT = art`
        *
       /^\
      /   \
     / . * \
    /   '   \
 __/_________\__
(______________)
`;

const GLASSES = art`
  .--.     .--.
 /    \___/    \
 \    /   \    /
  '--'     '--'
`;

const PLATFORM = art`
.---------------.
| PLATFORM  9¾  |
'---------------'
`;

/** Order matters: small screens only get the first few. */
export const SPRITES: SpriteDef[] = [
  sprite("snitch", [SNITCH_UP, SNITCH_DOWN], {
    depth: 0.55,
    fps: 7,
    roam: 12,
    shy: 12,
  }),
  sprite("bolt", [BOLT], { depth: 0.35, roam: 2, shy: 3 }),
  sprite("hallows", [HALLOWS], { depth: 0.22, roam: 1.5, shy: 2 }),
  sprite("owl", [OWL_OPEN, OWL_OPEN, OWL_OPEN, OWL_OPEN, OWL_BLINK], {
    depth: 0.62,
    fps: 3,
    roam: 3,
    shy: 5,
  }),
  sprite("wand", [WAND_A, WAND_B], { depth: 0.45, fps: 2, roam: 2, shy: 3 }),
  sprite("glasses", [GLASSES], { depth: 0.7, roam: 2, shy: 4 }),
  sprite("hat", [HAT], { depth: 0.3, roam: 1.5, shy: 3 }),
  sprite("platform", [PLATFORM], { depth: 0.4, roam: 1, shy: 2 }),
];

/** Spells that fall down the screen and get "cast" on click. */
export const SPELLS = [
  "lumos",
  "nox",
  "accio",
  "alohomora",
  "expelliarmus",
  "protego",
  "revelio",
  "reparo",
  "incendio",
  "stupefy",
  "obliviate",
  "riddikulus",
  "wingardium",
  "patronum",
];

/** The developer half of the rain. */
export const CODE_WORDS = [
  "const",
  "async",
  "await",
  "return",
  "import",
  "export",
  "git push",
  "npm i",
  "sudo",
  "null",
  "=> {}",
  "</>",
  "0xFF",
  "merge",
  "deploy",
  "fix()",
  "commit",
  "docker",
  "SELECT *",
  "<div/>",
];

export const RAIN_WORDS = [...SPELLS, ...CODE_WORDS];

/** Sparse to dense. Brightness picks the glyph. */
export const RAMP = Array.from(" .·:-~=+*/<>[{#%@");

export const SPARK_CHARS = ["*", "+", "·", ".", "'"];

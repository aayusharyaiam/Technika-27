# Technika ’27 · BIT Patna

Technika ’27 is BIT Patna’s festival website, built with Next.js 16, React 19, Tailwind CSS 4, and Supabase Auth. The site uses a Wizarding World theme with a scroll-driven castle sequence, a Sorting Hat account experience, and an interactive 3D common room.

## Run locally

Use Node.js 22.20.0, pinned in [`.nvmrc`](.nvmrc).

```bash
nvm use
npm ci
npm run dev
```

Open <http://localhost:3000>. To enable account features and contact submissions, create `.env.local` from [`.env.example`](.env.example) if it does not exist and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Set `NEXT_PUBLIC_API_URL` to the Technika backend for event registrations and alumni payments. Use the project’s publishable key. Public pages can build without Supabase credentials.

For a production preview, run `npm run build` followed by `npm start`.

## Pages and registration

| Routes | What they provide |
| --- | --- |
| `/`, `/timeline`, `/event-timeline` | Festival landing page and schedules |
| `/registrations`, `/events` | Registration hub and event signups |
| `/delegate`, `/delegate-registration`, `/delegate-group-registration`, `/accommodation` | Visiting delegation and accommodation information |
| `/core`, `/devs` | Core committee and developers |
| `/alumni`, `/merchandise`, `/marauders-map` | Alumni registry, merchandise, and festival map |
| `/contact`, `/privacy-policy`, `/terms-conditions` | Contact form and public policies |
| `/register`, `/login`, `/reset-password` | Account creation, sign-in, and password recovery |
| `/dashboard`, `/common-room` | Verified member dashboard and 3D common room |

The Events page lists 33 competitions in four collapsible sections, all open by default: Technical (14), Cultural (10), Fun & Arena (6), and E-Gaming (3). Fun & Arena includes Wall Painting, Pencil Sketching, and Art Attack. The E-Gaming section holds BGMI Blitz, Legacy of Valor, and Battle for Booyah. The tabs show one section at a time, and Cultural can also be filtered by discipline. Events and their categories are defined in `src/lib/events-data.ts`. Campus Quest is open to BIT Patna students only; its registration controls are hidden for users who are not eligible.

Verified BIT Patna student accounts can register for all events free from `/events`. Users with a confirmed alumni or delegate pass get solo events free. BIT Patna students receive their festival passes offline through the college. Confirmed registrations appear in the Dashboard and Common Room profile.

Event cards and briefs share the eligibility, prices, and registration state returned by `GET /event/registration-status`. They submit to `POST /event/:slug/register`, which checks eligibility and returns the Eventrr checkout URL for paid entries. **Complete payment** reopens a pending checkout. The page retries a failed registration-status load automatically up to three times and offers **Try again** if it still fails; returning from a payment page also refreshes the status. The Hackathon collects details for teams of 2–4, including the leader. Its Marauder’s Map link opens the Hackathon card.

Paid registration uses active Eventrr tickets mapped in the backend’s `EVENTRR_EVENT_IDS`. The ticket script lists Poetry, Wall Painting, Pencil Sketching, and Art Attack at ₹149 each. Paid Hackathon registration requires an approved Eventrr ticket ID mapped under `hackathon`. Eligible BIT Patna teams can register free before that mapping is added.

The alumni page displays the payment status saved in Supabase. **Refresh payment status** checks Eventrr on demand and updates the page in place. **Continue to payment** reuses the booking and its existing link while the link is valid. Eventrr webhooks and backend reconciliation update the saved status.

For rollout, apply backend migrations `008_event_registrations.sql`, `009_event_fees.sql`, and `010_event_teams.sql` and deploy the updated Technika backend. Set `NEXT_PUBLIC_API_URL` for the frontend deployment.

## Accounts and Supabase

- Enable email confirmation in Supabase Auth. Allow the local and deployed `/auth/callback` URLs in the project’s redirect settings. Use the final public origin for the production Site URL.
- The callback handles email confirmation and password recovery through a PKCE code or a token hash. It synchronizes the member profile after verification through the `ensure_own_profile` RPC. Password recovery is restricted to `/reset-password` and signs the user out after the change.
- The Sorting Hat flow lives in the registration and sign-in experience. `/sorting` redirects to `/register`. The app reads the assigned house from `profiles.house`; house and BIT eligibility are managed server-side and are not taken from editable Auth metadata.
- Account features expect a Supabase `profiles` table with the member’s ID, name, college, phone, house, and BIT student flag. The `20270101000001_lock_down_profiles.sql` migration restricts profile reads to each signed-in member’s own row, revokes direct profile writes, and provides narrow RPCs for profile setup and Common Room member listings. The `20270101000002_update_own_phone.sql` migration provides a verified account RPC for changing the member’s own phone number. The contact form writes to `contact_submissions` through the Supabase browser client. Configure row-level policies in Supabase for contact inserts.
- New passwords must contain at least 8 characters, include a letter and a number, and be no more than 72 bytes.
- `src/lib/profile.ts` reads the signed-in user's profile once and shares it between pages. Event status is reused for up to a minute and refreshed after a registration (`src/lib/request-cache.ts`). GET requests to the backend that hit its rate limit wait and retry once; writes are never repeated.
- The Dashboard lets a signed-in member add or edit their phone number. The update uses the `update_own_phone` RPC.
- The acceptance letter and the Common Room's opening loader play once per login on each browser. Signing out resets them (`src/lib/arrival-seen.ts`).

## Content and assets

The goblet on `/events` is pre-rendered from a 3D model. To change it, edit `scripts/goblet/goblet.frag` and run `node scripts/goblet/render.mjs` (needs Google Chrome and a GPU). It writes the images in `public/goblet`.

The site displays **15–17 January 2027** and **BIT Patna, Bihar**. Update the shared festival information in [`src/lib/festival.ts`](src/lib/festival.ts) when dates or venue details change. Event listings live in [`src/lib/events-data.ts`](src/lib/events-data.ts), and committee and developer information lives in [`src/lib/core-team.ts`](src/lib/core-team.ts) and [`src/lib/developers.ts`](src/lib/developers.ts).

The castle sequence uses separate desktop and mobile frame sources. Configure `NEXT_PUBLIC_CDN_BASE` or `NEXT_PUBLIC_CDN_BASE_MOBILE` to override the defaults in [`src/lib/config.ts`](src/lib/config.ts).

## Merchandise

The merchandise page features the Technika Zipper for **₹999**, with a size chart in inches for sizes S through 3XL. Visitors can add sizes and quantities to a cart saved on the device. Checkout is open; signed-in users can view their orders.

## Delegate portal and accommodation

`/delegate`, `/delegate-registration` and `/delegate-group-registration` (individual pass, group rooms) and `/accommodation` are fully built but show **coming soon** until switched on. BIT Patna students always see an offline-pass notice instead (`src/lib/entitlements.ts`).

Payments go through the backend (`NEXT_PUBLIC_API_URL`) and Eventrr:

- **Delegate pass:** ₹699 per person. For group rooms, every 5th pass is free; the captain pays once for the remaining passes, and each member finds their own entry QR on the group page after signing in.
- **Accommodation:** ₹1,499 per person for 3 nights with meals (as in 2K25). Not for BIT Patna students or paid alumni.

The prices shown here (`src/lib/delegate/config.ts`, `src/lib/accommodation.ts`) are display only; the backend charges the Eventrr ticket prices, so keep them in sync.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_DELEGATE_PORTAL=open` | Replace the delegate coming-soon pages with the live portal. |
| `NEXT_PUBLIC_ACCOMMODATION_PORTAL=open` | Replace the accommodation coming-soon page with booking. |
| `NEXT_PUBLIC_DELEGATE_API_URL` | Optional: a different backend for the delegate portal (defaults to `NEXT_PUBLIC_API_URL`). |
| `NEXT_PUBLIC_DELEGATE_API=mock` | Local testing only: an in-browser mock answers every delegate request (ignored in production builds). |

The committed `.env.development` opens both portals for `npm run dev` only. Production builds keep showing "coming soon" until the variables are set in Vercel. In mock mode, joining any unknown 15-character room code creates a demo room. Reset the mock with `localStorage.removeItem("technika27_delegate_mock")`.

In mock mode, a confirmed delegate can retrieve a demo entry QR; unconfirmed delegates receive a payment-not-confirmed response. Delegate status lookup checks the saved Supabase record before accepting a backend response that reports no payment or room, so a stale “nothing” response does not hide an existing saved status.

Delegate group rooms use invite links containing the room code. Opened invite links fill the room code into the join form; the invitation stays on the device while the member signs in or creates an account and is cleared after joining. Group member lists update when the user presses **Refresh**. Returning to the page after completing payment in a new tab checks the payment status. When delegate status cannot be read from the backend or the member’s saved Supabase record, the portal shows a retry option and keeps registration choices unavailable until the status loads.

Backend endpoints and rules: see the backend README (Delegate, Accommodation).

## Checks

```bash
npm test
npm run typecheck
```

`npm test` runs ESLint and the production build. `npm run typecheck` runs the TypeScript 7 native compiler. GitHub Actions runs lint, a production build, and a production dependency audit on pull requests and pushes to `main`, `latest-update`, `feat/**`, and `fix/**`.

## Deployment

Use the Next.js preset in Vercel and the Node.js 22 runtime. Set the Supabase variables for account and contact functionality and `NEXT_PUBLIC_SITE_URL` to the public production origin for canonical URLs and auth redirects. Configure the production callback in Supabase before testing sign-up and password recovery.

The site exposes `/sitemap.xml`, `/robots.txt`, and `/manifest.webmanifest`. Vercel previews are excluded from indexing. Set `GOOGLE_SITE_VERIFICATION` if you use Google Search Console.

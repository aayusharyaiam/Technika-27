import { expect, test, type Page } from "@playwright/test";

const events = {
  hackathon: "Hackathon",
  "competitive-programming": "Competitive Programming",
  poetry: "Poetry",
  "wall-painting": "Wall Painting",
  "pencil-sketching": "Pencil Sketching",
  "art-attack": "Art Attack",
  "youth-parliament": "Youth Parliament",
} as const;
type Slug = keyof typeof events;
const teams = {
  hackathon: { min: 2, max: 4 },
  "competitive-programming": { min: 2, max: 2, solo: true },
  "wall-painting": { min: 2, max: 30, solo: true },
  "art-attack": { min: 2, max: 30, solo: true },
};
const contact = { full_name: "Rowan Vale", phone: "+919876543210", college: "Test College" };
const checkout = "https://checkout-fixture.test/my-booking";

test.use({ reducedMotion: "reduce" });

async function signIn(page: Page, access: "all" | "solo" | null, fees: Partial<Record<Slug, number>>) {
  const user = {
    id: "10000000-0000-4000-8000-000000000001",
    email: "rowan@example.test",
    email_confirmed_at: "2026-01-01T00:00:00Z",
    app_metadata: { provider: "email" },
    user_metadata: contact,
  };
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = [
    encode({ alg: "HS256", typ: "JWT" }),
    encode({ sub: user.id, exp: expiresAt }),
    Buffer.from("fixture").toString("base64url"),
  ].join(".");
  const session = { access_token: token, refresh_token: "fixture", expires_at: expiresAt, user };
  await page.context().addCookies([{
    name: "sb-registration-fixture-auth-token",
    value: `base64-${encode(session)}`,
    url: "http://127.0.0.1:3410",
  }]);
  const statuses: Partial<Record<Slug, string>> = {};
  const submissions: { slug: string; body: unknown }[] = [];
  await page.route("https://registration-fixture.test/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET, POST",
      } });
    }
    if (path === "/auth/v1/user") return route.fulfill({ json: user });
    if (path === "/rest/v1/profiles") return route.fulfill({ json: [{ ...contact, house: "gryffindor" }] });
    if (path === "/event/registration-status") {
      expect(request.headers().authorization).toBe(`Bearer ${token}`);
      return route.fulfill({ json: { access, fees, teamFees: { "competitive-programming": 299, "youth-parliament": 499 }, stayFees: access === "all" ? {} : { "youth-parliament": 1499 }, teams, events: statuses } });
    }
    const match = path.match(/^\/event\/([^/]+)\/register$/);
    if (match) {
      expect(request.method()).toBe("POST");
      expect(request.headers().authorization).toBe(`Bearer ${token}`);
      const slug = match[1] as Slug;
      submissions.push({ slug, body: request.postDataJSON() });
      const status = fees[slug] === 0 ? "confirmed" : "pending_payment";
      statuses[slug] = status;
      return route.fulfill({ json: { status, paymentUrl: checkout } });
    }
    return route.fulfill({ status: 404 });
  });
  await page.route(checkout, (route) => route.fulfill({ body: "Eventrr test checkout" }));
  return submissions;
}

async function expectAction(page: Page, slug: Slug, label: string, role: "button" | "link" = "button") {
  const card = page.locator(`article#${slug}`);
  const action = { name: `${label}: ${events[slug]}`, exact: true };
  await expect(card.getByRole(role, action)).toBeVisible();
  await card.getByRole("button", { name: `Read brief for ${events[slug]}`, exact: true }).click();
  const brief = page.getByRole("dialog");
  await expect(brief.getByRole(role, action)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(brief).toBeHidden();
}

async function fillMember(page: Page, name: string) {
  const member = page.getByRole("group", { name });
  await member.getByLabel("Full name").fill("Mira Finch");
  await member.getByLabel("Email").fill(`${name.replace("Member ", "member")}@example.test`);
  await member.getByLabel("Phone").fill("9876543211");
  await member.getByLabel("College").fill(contact.college);
}

test("the map links to the Hackathon card and events offer sign-in", async ({ page }) => {
  await page.goto("/marauders-map");
  // Keyboard, not click: the page can still shift while it loads, so a mouse press and release may miss the link.
  await page.getByRole("link", { name: "Hackathon registration", exact: true }).press("Enter");
  await expect(page).toHaveURL(/\/events#hackathon$/);
  await expect(page.locator("article#hackathon")).toBeInViewport();
  await expect(page.locator('a[href*="unstop.com"]')).toHaveCount(0);
  for (const slug of Object.keys(events) as Slug[]) await expectAction(page, slug, "Sign in to register", "link");
});

test("Competitive Programming offers solo entry even when the API advertises a team fee", async ({ page }) => {
  const submissions = await signIn(page, "solo", { "competitive-programming": 0 });
  await page.goto("/events");
  const card = page.locator("article#competitive-programming");
  await expect(card.getByText("Solo", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Register free: Competitive Programming", exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: /^Team ·/ })).toHaveCount(0);
  await card.getByRole("button", { name: "Read brief for Competitive Programming", exact: true }).click();
  const brief = page.getByRole("dialog");
  await expect(brief.getByText("Solo", { exact: true })).toBeVisible();
  await expect(brief.getByRole("button", { name: /^Team ·/ })).toHaveCount(0);
  await brief.getByRole("button", { name: "Register free: Competitive Programming", exact: true }).click();
  await expect(brief.getByRole("status")).toHaveText("Registered");
  expect(submissions).toEqual([{ slug: "competitive-programming", body: expect.objectContaining({
    entry: "solo", name: contact.full_name,
  }) }]);
});

test("Youth Parliament offers solo entry with or without accommodation, never teams", async ({ page }) => {
  const submissions = await signIn(page, null, { "youth-parliament": 799 });
  await page.goto("/events");
  const card = page.locator("article#youth-parliament");
  await expect(card.getByRole("button", { name: "Solo · ₹799: Youth Parliament", exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: /^Team ·/ })).toHaveCount(0);
  await card.getByRole("button", { name: "Solo + Accommodation · ₹1,499: Youth Parliament", exact: true }).click();
  await expect(page).toHaveURL(checkout);
  expect(submissions).toEqual([{ slug: "youth-parliament", body: expect.objectContaining({ entry: "stay", name: contact.full_name }) }]);
});

test("paid Hackathon teams open Eventrr checkout and can resume pending payment", async ({ page }) => {
  const submissions = await signIn(page, null, { hackathon: 499 });
  await page.goto("/events");
  await expectAction(page, "hackathon", "Register · ₹499");
  await page.getByRole("button", { name: "Register · ₹499: Hackathon", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Register for Hackathon" });
  await expect(form.getByText("Team of 2–4, including you.")).toBeVisible();
  await fillMember(page, "Member 2");
  await form.getByRole("button", { name: "Pay ₹499", exact: true }).click();
  await expect(page).toHaveURL(checkout);
  await page.goto("/events");
  await expectAction(page, "hackathon", "Complete payment");
  await page.getByRole("button", { name: "Complete payment: Hackathon", exact: true }).click();
  await expect(page).toHaveURL(checkout);
  expect(submissions).toEqual([
    { slug: "hackathon", body: expect.objectContaining({
      entry: "team", members: [expect.objectContaining({ name: "Mira Finch" })],
    }) },
    { slug: "hackathon", body: {} },
  ]);
});

test("BIT Patna students can register a Hackathon team for free", async ({ page }) => {
  const fees = Object.fromEntries(Object.keys(events).map((slug) => [slug, 0]));
  const submissions = await signIn(page, "all", fees);
  await page.goto("/events");
  for (const slug of Object.keys(events) as Slug[]) await expectAction(page, slug, "Register free");
  await page.getByRole("button", { name: "Register free: Hackathon", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Register for Hackathon" });
  await expect(form.getByText("Team of 2–4, including you.")).toBeVisible();
  await fillMember(page, "Member 2");
  await form.getByRole("button", { name: "Register free", exact: true }).click();
  await expect(page.locator("article#hackathon").getByRole("status")).toHaveText("Registered");
  expect(submissions).toEqual([{ slug: "hackathon", body: expect.objectContaining({
    entry: "team", name: contact.full_name, members: [expect.objectContaining({ name: "Mira Finch" })],
  }) }]);
});

test("paid cultural entries open Eventrr checkout and can resume pending payment", async ({ page }) => {
  const fees = { poetry: 149, "wall-painting": 149, "pencil-sketching": 149, "art-attack": 149 };
  const submissions = await signIn(page, null, fees);
  await page.goto("/events");
  await expect(page.locator("article#hackathon")).toContainText("Registration opening soon");
  for (const slug of Object.keys(fees) as Slug[]) await expectAction(page, slug, "Register · ₹149");
  await page.getByRole("button", { name: "Register · ₹149: Poetry", exact: true }).click();
  await expect(page).toHaveURL(checkout);
  await page.goto("/events");
  await page.getByRole("button", { name: "Complete payment: Poetry", exact: true }).click();
  await expect(page).toHaveURL(checkout);
  await page.goto("/events");
  await page.getByRole("button", { name: "Register · ₹149: Wall Painting", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Register for Wall Painting" });
  await form.getByRole("radio", { name: "Team", exact: true }).check();
  await fillMember(page, "Member 2");
  await form.getByRole("button", { name: "Pay ₹149", exact: true }).click();
  await expect(page).toHaveURL(checkout);
  expect(submissions).toEqual([
    { slug: "poetry", body: expect.objectContaining({ entry: "solo", name: contact.full_name }) },
    { slug: "poetry", body: {} },
    { slug: "wall-painting", body: expect.objectContaining({
      entry: "team", members: [expect.objectContaining({ name: "Mira Finch" })],
    }) },
  ]);
});

test("a failed load is retried without a page refresh, then offers Try again", async ({ page }) => {
  await signIn(page, null, { poetry: 149 });
  let failures = 1;
  await page.route("https://registration-fixture.test/event/registration-status", (route) =>
    route.request().method() === "GET" && failures-- > 0 ? route.abort() : route.fallback());
  const card = page.locator("article#poetry");
  const register = card.getByRole("button", { name: "Register · ₹149: Poetry", exact: true });

  await page.goto("/events");
  await expect(register).toBeVisible();
  expect(failures).toBeLessThan(1);

  failures = Infinity;
  await page.reload();
  const again = card.getByRole("button", { name: "Try again", exact: true });
  await expect(again).toBeEnabled();
  failures = 0;
  await again.click();
  await expect(register).toBeVisible();
});

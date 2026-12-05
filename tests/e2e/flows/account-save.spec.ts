import { test, expect } from "@playwright/test";

test("a handoff survives sign-in and saves only after the parent confirms the destination account", async ({
  page,
}) => {
  await page.route(/^https?:\/\/(?!localhost:4173\/)/, route => route.abort());
  await page.route("**/api/v1/telemetry/**", route => route.fulfill({status: 204}));
  const token = "x".repeat(43);
  const tripData = {
    trip: {
      destination: "Seattle",
      startDate: "2027-05-01",
      endDate: "2027-05-01",
    },
    parsed: { destination: "Seattle", adults: 2, childrenAges: [4] },
    scheduledItinerary: [
      {
        day: "Day 1",
        date: "2027-05-01",
        scheduled: [{ name: "Discovery Park", id: "park", duration: 60 }],
      },
    ],
    tripPlan: { dailyItinerary: [], suggestedActivities: [] },
  };
  const user = {
    id: "5fd90167-15cb-4467-b91c-81ccbd5de551",
    email: "parent@example.com",
    is_anonymous: false,
    aud: "authenticated",
    role: "authenticated",
    app_metadata: { provider: "email" },
    user_metadata: {},
    identities: [{ provider: "email" }],
    created_at: new Date().toISOString(),
  };
  const access = [
    "eyJhbGciOiJIUzI1NiJ9",
    Buffer.from(
      JSON.stringify({
        sub: user.id,
        exp: Math.floor(Date.now() / 1000) + 3600,
        role: "authenticated",
      }),
    ).toString("base64url"),
    "fake",
  ].join(".");
  let saved: any;
  await page.route("**/api/v1/mcp/itinerary/view", (route) => {
    expect(route.request().headers()["x-trip-share-token"]).toEqual(token);
    return route.fulfill({
      json: {
        snapshot: { schemaVersion: 1, tripData },
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      },
    });
  });
  await page.route("**/api/v1/social-save/config", (route) =>
    route.fulfill({
      json: { url: "http://localhost:4173", key: "public-test-key" },
    }),
  );
  let savedProfile: any;
  await page.route("**/api/v1/profile/me", (route) => {
    if (route.request().method() === "PUT") {
      savedProfile = route.request().postDataJSON();
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({ json: { profile: { food: { cuisinesLiked: ["thai"] } }, summary: "Foodies" } });
  });
  await page.route("**/auth/v1/otp**", (route) => route.fulfill({ json: {} }));
  await page.route("**/auth/v1/verify**", (route) =>
    route.fulfill({
      json: {
        user,
        access_token: access,
        refresh_token: "test-refresh",
        expires_in: 3600,
        token_type: "bearer",
      },
    }),
  );
  await page.route("**/rest/v1/account_trips**", (route) => {
    if (route.request().method() === "POST") {
      saved = route.request().postDataJSON();
      return route.fulfill({ status: 201, body: "" });
    }
    const params = new URL(route.request().url()).searchParams;
    if (route.request().method() === "PATCH") {
      expect(params.get("user_id")).toBe("eq." + user.id);
      expect(params.get("id")).toBe("eq." + saved.id);
      if (params.get("updated_at") !== "eq." + saved.updated_at)
        return route.fulfill({ json: null });
      saved = { ...saved, ...route.request().postDataJSON() };
      return route.fulfill({ json: { id: saved.id } });
    }
    if (route.request().method() === "DELETE") {
      expect(params.get("user_id")).toBe("eq." + user.id);
      expect(params.get("id")).toBe("eq." + saved.id);
      expect(params.get("updated_at")).toBe("eq." + saved.updated_at);
      const removed = saved;
      saved = undefined;
      return route.fulfill({ json: { id: removed.id } });
    }
    if (params.get("select") === "destination,snapshot,updated_at")
      return route.fulfill({ json: saved ? [{ destination: saved.destination, snapshot: saved.snapshot, updated_at: saved.updated_at }] : [] });
    const single = route.request().headers().accept?.includes("object");
    return route.fulfill({
      json: single
        ? saved
        : saved
          ? [{ id: saved.id, destination: saved.destination }]
          : [],
    });
  });
  await page.goto("/s#mcp=" + token);
  await page.getByRole("button", { name: "Save trip", exact: true }).click();
  await page.getByLabel("Email address").fill(user.email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await page.getByLabel("Verification code").fill("123456");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(
    page.getByRole("button", { name: "Save to this account" }),
  ).toBeVisible();
  expect(saved).toBeUndefined();
  await page.goto("/account");
  await page.getByRole("button", { name: "Save to this account" }).click();
  await expect(page.getByText("Trip saved to your account.")).toBeVisible();
  expect(saved.user_id).toBe(user.id);
  expect(saved.snapshot.tripData.scheduledItinerary[0].scheduled[0].id).toBe(
    "park",
  );
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("Save undone.")).toBeVisible();
  expect(saved).toBeUndefined();
  await page.getByRole("button", { name: "Save to this account" }).click();
  await page.getByRole("button", { name: "Seattle", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  // A trip opened from the account reads as saved, and saving again updates it.
  await expect(
    page.getByRole("button", { name: "Saved", exact: true }),
  ).toBeVisible();
  const original = structuredClone(saved);
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await page.getByRole("button", { name: "Update saved trip" }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("Save undone.")).toBeVisible();
  expect(saved).toEqual(original);

  await page.getByRole("button", { name: "Update saved trip" }).click();
  await expect(page.getByText("Trip saved to your account.")).toBeVisible();
  const subsequent = { ...saved, destination: "Updated elsewhere", updated_at: "2030-01-01T00:00:00Z" };
  saved = subsequent;
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText(/trip has changed since you saved it/i)).toBeVisible();
  expect(saved).toBe(subsequent);

  // The signed-in home lists the account's saved trips and opens one.
  await page.goto("/");
  const shelf = page.getByRole("region", { name: "Saved trips" });
  await shelf.getByRole("link", { name: "Updated elsewhere" }).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();

  // The family typed into the trip can be saved to the account profile without losing the rest of it.
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await page.getByRole("button", { name: "Save this trip's family" }).click();
  await expect(page.getByText("This trip's family is saved to your account profile.")).toBeVisible();
  expect(savedProfile.summary).toBe("Foodies");
  expect(savedProfile.profile.food).toEqual({ cuisinesLiked: ["thai"] });
  expect(savedProfile.profile.family.kidsDetails).toBe("Child aged 4");
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const publicPage = (fileName) => readFileSync(
  path.resolve("src/frontend/public", fileName),
  "utf8",
);

test("App Store privacy policy states collection, third parties, retention, and deletion", () => {
  const html = publicPage("privacy.html");

  assert.ok(!html.includes("does not currently use cookies or analytics tracking"));
  assert.ok(!html.includes("We do not store your trip data on our servers."));
  assert.match(html, /parents and guardians/i);
  assert.match(html, /not directed to children/i);
  assert.match(html, /Trip planning content/i);
  assert.match(html, /Third-party services/i);
  assert.match(html, /Data retention/i);
  assert.match(html, /request deletion/i);
  assert.match(html, /privacy-choices\.html/i);
  assert.match(html, /Apple Weather/i);
  assert.match(html, /optional opt-in product analytics/i);
  assert.match(html, /does not include the PostHog SDK/i);
  assert.match(html, /does not send raw trip prompts/i);
  assert.match(html, /Turning analytics off in Settings stops future product analytics events/i);
});

test("privacy choices page gives App Store user privacy controls and deletion instructions", () => {
  const html = publicPage("privacy-choices.html");

  assert.match(html, /User Privacy Choices/i);
  assert.match(html, /Delete local data on iPhone/i);
  assert.match(html, /Request server-side deletion/i);
  assert.match(html, /California privacy rights/i);
  assert.match(html, /we do not sell/i);
  assert.match(html, /Share Product Analytics toggle/i);
  assert.match(html, /off by default/i);
  assert.match(html, /does not use the PostHog SDK/i);
  assert.match(html, /raw prompts/i);
});

test("terms and safety disclosures position guidance as informational, not legal advice", () => {
  const terms = publicPage("terms.html");
  const safety = publicPage("safety-disclosures.html");

  assert.match(terms, /parents and guardians/i);
  assert.match(terms, /not legal advice/i);
  assert.match(terms, /local authorities/i);
  assert.match(safety, /human review/i);
  assert.match(safety, /car-seat/i);
  assert.match(safety, /pet travel/i);
  assert.match(safety, /WeatherKit/i);
});

test("support page provides contact and required public policy links", () => {
  const html = publicPage("support.html");

  assert.match(html, /Support/i);
  assert.match(html, /support@sproutroute\.app/);
  assert.match(html, /privacy@sproutroute\.app/);
  assert.match(html, /privacy\.html/i);
  assert.match(html, /terms\.html/i);
  assert.match(html, /privacy-choices\.html/i);
});

test("privacy policy covers shared links, calendar, and says web sessions are not recorded", () => {
  const html = publicPage("privacy.html");

  assert.ok(!html.includes("Last updated: May 6, 2026"));
  assert.match(html, /Shared trip links/i);
  assert.match(html, /packing list/i);
  assert.match(html, /never includes your original prompt, imported profile, children's ages or pet details/i);
  assert.match(html, /Anyone who has the link can view/i);
  assert.match(html, /7 days after the trip ends/i);
  assert.match(html, /Stop sharing/);
  assert.match(html, /write-only access/i);
  assert.match(html, /web app does not record sessions or screens/i);
  assert.match(html, /asked to agree before your trip text is first sent/i);
  assert.ok(!/error information, diagnostic events/i.test(html));
});

test("privacy choices page says the web app does not record sessions", () => {
  assert.match(publicPage("privacy-choices.html"), /does not record sessions or screens/i);
});

test("public pages no longer describe Trip Hub, location sharing, or App Review", () => {
  for (const page of ["privacy.html", "support.html", "terms.html", "privacy-choices.html"]) {
    const html = publicPage(page);
    assert.doesNotMatch(html, /Trip Hub|group trip|location sharing|shared location|App Review|reviewer/i, page);
  }
  for (const page of ["support.html", "privacy-choices.html"]) {
    assert.match(publicPage(page), /Stop sharing/, page);
  }
});

test("universal links no longer claim Trip Hub invite paths", () => {
  const aasa = JSON.parse(publicPage(".well-known/apple-app-site-association"));
  assert.deepEqual(aasa.applinks.details[0].components, []);
});

test("index.html has the Smart App Banner and absolute link-preview tags", () => {
  const html = readFileSync(path.resolve("src/frontend/index.html"), "utf8");
  assert.match(html, /<meta name="apple-itunes-app" content="app-id=6759532704"/);
  assert.match(html, /<meta property="og:title" content="SproutRoute: family trip plans"/);
  assert.match(html, /<meta property="og:image" content="https:\/\/www\.sproutroute\.app\/og-image\.png"/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image"/);
  const png = readFileSync(path.resolve("src/frontend/public/og-image.png"));
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});

test("V3 account disclosures explain sign-in, account saves, and connector access", () => {
  const policy = publicPage("privacy.html");
  assert.match(policy, /relay email/i);
  assert.match(policy, /MCP connector/i);
  assert.match(policy, /saved trips and places/i);
  assert.match(publicPage("privacy-choices.html"), /Apple.*authoriz/i);
});

test("NIT-29 disclosures cover Google sign-in, location, rights, and core terms", () => {
  const policy = publicPage("privacy.html");
  const terms = publicPage("terms.html");
  const choices = publicPage("privacy-choices.html");

  for (const html of [policy, terms, choices]) assert.match(html, /Google/);
  assert.match(policy, /Nominatim/);
  assert.match(policy, /coordinates are not sent to AI providers/i);
  assert.match(policy, /45 days/);
  assert.match(policy, /authorized agent/i);
  assert.match(terms, /at least 18 years old/i);
  assert.match(terms, /Suspension and termination/);
  assert.match(terms, /Copyright complaints/);
  assert.match(terms, /US\$50/);
  assert.match(terms, /affiliate links/i);
  assert.match(choices, /On the website, sign in, open My account, and choose Delete account/);
  assert.match(policy, /operated by Nitish Prasad/);
  assert.match(terms, /operated by Nitish Prasad/);
  assert.match(terms, /laws of the State of Washington/);
  assert.match(terms, /King County, Washington/);
  assert.match(terms, /small claims court/);
  assert.match(terms, /mandatory consumer laws of the country where you live/);
  for (const page of ["privacy.html", "terms.html", "privacy-choices.html", "support.html"]) {
    assert.doesNotMatch(publicPage(page), /@gmail\.com/, page);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

for (const file of ["src/App.jsx", ...["support", "terms", "privacy", "privacy-choices", "safety-disclosures"].map(page => "public/" + page + ".html")]) {
  test(file + " credits Useful Makers in the footer", () => {
    const source = readFileSync(new URL("../../src/frontend/" + file, import.meta.url), "utf8");
    const footer = source.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1] || "";
    assert.match(footer, /<a\b[^>]*href="https:\/\/usefulmakers\.com\/"[^>]*>An App by Useful Makers<\/a>/);
  });
}

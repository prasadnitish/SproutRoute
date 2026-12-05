import { test, expect, type Page } from "@playwright/test";
import path from "node:path";

async function openDashboard(page: Page, url: string, file: string) {
  await page.route(url, route => route.fulfill({
    path: path.resolve("src/backend", file), contentType: "text/html",
  }));
  await page.goto(url);
}

const trace = {
  meta: { run_id: "fixture-request", complete: true, cost_attribution_version: 1 },
  spans: [{ label: "Synthetic request", start_ms: 0, end_ms: 2000, status: "ok" }],
};

test("empty refresh clears all selected trace details and a later refresh restores export", async ({ page }) => {
  let traces = [trace];
  await page.route("**/api/v1/ops/traces", route => route.fulfill({ json: { traces } }));
  await openDashboard(page, "http://ops.test/ops/traces", "trace-dashboard.html");
  const download = page.getByRole("button", { name: "Export trace" });
  await expect(page.locator("#heading")).toHaveText("Synthetic request");
  await expect(download).toBeEnabled();
  traces = [];
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByRole("status")).toContainText("No traces yet");
  await expect(page.locator("#runs option, #waterfall .row")).toHaveCount(0);
  await expect(page.locator("#heading")).toHaveText("Request trace");
  for (const id of ["elapsed", "count", "failures"]) await expect(page.locator("#" + id)).toHaveText("—");
  for (const id of ["meta", "coverage"]) await expect(page.locator("#" + id)).toBeEmpty();
  await expect(page.locator("#trace-cost")).toHaveText("Unknown");
  await expect(download).toBeDisabled();
  traces = [trace];
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(download).toBeEnabled();
  await expect(page.locator("#waterfall .row")).toHaveCount(1);
});

test("trace refresh distinguishes service outages and authentication failures", async ({ page }) => {
  let status = 503;
  await page.route("**/api/v1/ops/traces", route => route.fulfill({ status, json: {} }));
  await openDashboard(page, "http://ops.test/ops/traces", "trace-dashboard.html");
  await expect(page.getByRole("status")).toContainText(/try again/i);
  await expect(page.getByRole("status")).not.toContainText(/sign in/i);
  await expect(page.getByRole("button", { name: "Export trace" })).toBeDisabled();
  for (status of [401, 403]) {
    await page.getByRole("button", { name: "Refresh" }).click();
    await expect(page.getByRole("status")).toContainText(/sign in/i);
  }
});

test("model and task error cells render positive counts as badges and zero as text", async ({ page }) => {
  const records = { "sample": { errors: 1 }, "another": { errors: 0 } };
  await page.route("**/api/v1/ops/metrics", route => route.fulfill({ json: { modelUsage: records, aiByTask: records } }));
  await openDashboard(page, "http://ops.test/ops", "dashboard.html");
  for (const table of ["Model Usage", "AI Calls by Task"]) {
    const rows = page.getByText(table, { exact: true }).locator("..").locator("tbody tr");
    await expect(rows.first().locator("td").last().locator(".badge-r")).toHaveText("1");
    await expect(rows.last().locator("td").last()).toHaveText("0");
    await expect(rows.last().locator(".badge")).toHaveCount(0);
  }
});

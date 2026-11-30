import assert from "node:assert/strict";
import { devices, webkit } from "playwright";

const baseUrl = process.argv[2] ?? "http://localhost:3101";
const browser = await webkit.launch();

try {
  const page = await browser.newPage({
    ...devices["iPhone SE"],
    viewport: { width: 320, height: 640 },
  });
  const replayErrors = [];
  page.on("pageerror", (error) => replayErrors.push(error.message));
  page.on("crash", () => replayErrors.push("WebKit page crashed"));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (url) => {
          const week = [...document.querySelectorAll('svg[role="img"] text')]
            .find((label) => /^\d{4}-\d{2}-\d{2}$/.test(label.textContent));
          document.documentElement.dataset.copiedUrl = url;
          document.documentElement.dataset.copiedPlayhead = week?.textContent;
        },
      },
    });
  });

  for (const path of ["/", "/time-machine"]) {
    await page.goto(new URL(path, baseUrl).href);
    const tabList = page.locator(".macro-topbar [role=tablist]");
    await tabList.waitFor();
    const fits = await tabList.evaluate((list) => {
      const header = list.closest(".macro-topbar-inner");
      const bounds = list.getBoundingClientRect();
      return header.scrollWidth <= header.clientWidth &&
        list.scrollWidth <= list.clientWidth &&
        [...list.querySelectorAll('[role="tab"]')].every((tab) => {
          const rect = tab.getBoundingClientRect();
          return rect.left >= bounds.left && rect.right <= bounds.right;
        });
    });
    assert.ok(fits, `All header controls should fit at 320px on ${path}`);
  }

  const slider = page.getByRole("slider");
  await page.waitForURL(/week=/);
  const latestIndex = Number(await slider.inputValue());

  await page.getByRole("button", { name: "1Y/s", exact: true }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction(() => Number(document.querySelector(".tm-slider")?.value) >= 160);

  await page.getByRole("button", { name: "Share scenario", exact: true }).click();
  const copiedUrl = await page.locator("html").getAttribute("data-copied-url");
  const copiedWeek = new URL(copiedUrl).searchParams.get("week");
  assert.equal(copiedWeek, await page.locator("html").getAttribute("data-copied-playhead"));
  assert.ok(copiedWeek < new URL(page.url()).searchParams.get("week"));

  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const pausedIndex = Number(await slider.inputValue());
  assert.ok(pausedIndex >= 160 && pausedIndex < latestIndex);
  const pausedWeek = await page.locator("svg[role=img] text").filter({ hasText: /^\d{4}-\d{2}-\d{2}$/ }).textContent();
  await page.waitForURL((url) => url.searchParams.get("week") === pausedWeek);
  await page.reload();
  assert.equal(Number(await slider.inputValue()), pausedIndex);
  assert.deepEqual(replayErrors, []);

  console.log("iPhone-sized WebKit passed the navigation, replay, sharing, and reload checks.");
} finally {
  await browser.close();
}

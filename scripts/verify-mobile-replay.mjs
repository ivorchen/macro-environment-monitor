import assert from "node:assert/strict";
import { devices, webkit } from "playwright";

const baseUrl = process.argv[2] ?? "http://localhost:3101";
const browser = await webkit.launch();

try {
  const page = await browser.newPage({
    ...devices["iPhone SE"],
    viewport: { width: 320, height: 640 },
  });
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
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

  const routes = [
    {
      path: "/",
      initial: "Overview",
      alternate: "Indicators",
      labels: ["Overview", "Indicators", "Sectors", "Senate trades"],
    },
    {
      path: "/time-machine",
      initial: "Crisis Replay",
      alternate: "What-If Lab",
      labels: ["Crisis Replay", "What-If Lab", "Historical Analogs", "Regime Card Studio"],
    },
  ];

  const navigationButton = (target, label) =>
    target.getByRole("button", { name: `Primary navigation: ${label}`, exact: true });

  const waitForNavigation = async (target, label) => {
    await navigationButton(target, label).waitFor();
    await target.getByRole("tabpanel", { name: label, exact: true }).waitFor();
  };

  for (const route of routes) {
    await desktop.goto(new URL(route.path, baseUrl).href);
    const desktopTabs = desktop.locator('.macro-topbar [role="tablist"]');
    await desktopTabs.waitFor();
    assert.equal(await desktopTabs.isVisible(), true, `Desktop tablist should remain visible on ${route.path}`);

    await page.goto(new URL(route.path, baseUrl).href);
    const mobileTabs = page.locator('.macro-topbar [role="tablist"]');
    await waitForNavigation(page, route.initial);
    assert.equal(await mobileTabs.isVisible(), false, `Mobile tablist should be hidden on ${route.path}`);

    const headerFits = await page.locator(".macro-topbar-inner").evaluate((header) => {
      const bounds = header.getBoundingClientRect();
      return header.scrollWidth <= header.clientWidth &&
        bounds.left >= 0 && bounds.right <= window.innerWidth;
    });
    assert.ok(headerFits, `Header controls should fit at 320px on ${route.path}`);

    const headerLayout = await page.locator(".macro-topbar-inner").evaluate((header) => {
      const brand = header.querySelector(".brand-pill");
      const utilities = header.querySelector(".workspace-nav-actions");
      const hamburger = header.querySelector('.workspace-nav-mobile button[aria-label^="Primary navigation:"]');
      if (!(brand instanceof HTMLElement) || !(utilities instanceof HTMLElement) || !(hamburger instanceof HTMLElement)) {
        return null;
      }
      const visibleActions = [...utilities.children].filter((child) => {
        const element = child instanceof HTMLElement ? child : null;
        return element !== null && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden";
      });
      const centerY = (element) => {
        const bounds = element.getBoundingClientRect();
        return bounds.top + bounds.height / 2;
      };
      const innerBounds = header.getBoundingClientRect();
      const style = getComputedStyle(header);
      const contentRight = innerBounds.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight);
      return {
        brandVisible: brand.getClientRects().length > 0,
        utilitiesVisible: utilities.getClientRects().length > 0,
        visibleActionCount: visibleActions.length,
        centers: [centerY(brand), centerY(hamburger), ...visibleActions.map(centerY)],
        hamburgerRight: hamburger.getBoundingClientRect().right,
        contentRight,
      };
    });
    assert.ok(headerLayout, `Mobile header should expose brand, utility actions, and hamburger on ${route.path}`);
    assert.equal(headerLayout.brandVisible, true, `Mobile brand should be visible on ${route.path}`);
    assert.equal(headerLayout.utilitiesVisible, true, `Mobile utility actions should be visible on ${route.path}`);
    assert.ok(headerLayout.visibleActionCount > 0, `Mobile utility actions should contain visible controls on ${route.path}`);
    assert.ok(
      Math.max(...headerLayout.centers) - Math.min(...headerLayout.centers) <= 2,
      `Mobile brand, utility actions, and hamburger should share one vertically centered row on ${route.path}`,
    );
    assert.ok(
      Math.abs(headerLayout.hamburgerRight - headerLayout.contentRight) <= 1,
      `Mobile hamburger should align to the right content edge on ${route.path}`,
    );

    await navigationButton(page, route.initial).tap();
    const menu = page.getByRole("menu");
    await menu.waitFor();
    const menuItems = menu.getByRole("menuitemradio");
    assert.equal(
      await menuItems.count(),
      route.labels.length,
      `Mobile navigation should have exactly four choices on ${route.path}`,
    );
    for (const label of route.labels) {
      assert.equal(
        await menu.getByRole("menuitemradio", { name: label, exact: true }).count(),
        1,
        `Mobile navigation should include ${label} on ${route.path}`,
      );
    }
    const menuFits = await menu.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= window.innerWidth &&
        bounds.top >= 0 && bounds.bottom <= window.innerHeight;
    });
    assert.ok(menuFits, `Mobile navigation menu should fit at 320px on ${route.path}`);
    assert.equal(
      await menu.getByRole("menuitemradio", { name: route.initial, exact: true }).getAttribute("aria-checked"),
      "true",
      `Initial mobile navigation item should be checked on ${route.path}`,
    );

    await menu.getByRole("menuitemradio", { name: route.alternate, exact: true }).tap();
    await menu.waitFor({ state: "hidden" });
    await waitForNavigation(page, route.alternate);
    await navigationButton(page, route.alternate).tap();
    await menu.waitFor();
    assert.equal(
      await menu.getByRole("menuitemradio", { name: route.alternate, exact: true }).getAttribute("aria-checked"),
      "true",
      `Alternate mobile navigation item should be checked on ${route.path}`,
    );
    await menu.getByRole("menuitemradio", { name: route.initial, exact: true }).tap();
    await menu.waitFor({ state: "hidden" });
    await waitForNavigation(page, route.initial);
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

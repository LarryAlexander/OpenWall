import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.beforeEach(async ({ page }) => {
  await page.goto("./");
});

async function visit(page: Page, name: string) {
  const nav = page.locator(".sidebar");
  await expect(nav).toBeVisible();
  const destination = nav.getByRole("button", { name, exact: true });
  const more = nav.getByRole("button", { name: "More", exact: true });
  if (await more.isVisible() && !await destination.isVisible()) await more.click();
  await destination.click();
}

async function expectNoHorizontalOverflow(page: import("@playwright/test").Page) {
  const widths = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(
    widths.document,
    `document width ${widths.document}px exceeded the ${widths.viewport}px viewport`,
  ).toBeLessThanOrEqual(widths.viewport);
  expect(
    widths.body,
    `body width ${widths.body}px exceeded the ${widths.viewport}px viewport`,
  ).toBeLessThanOrEqual(widths.viewport);
}

async function failNextIndexedDbPut(page: Page, objectStoreName: string) {
  await page.evaluate((targetStoreName) => {
    const objectStorePrototype = IDBObjectStore.prototype;
    const originalPut = objectStorePrototype.put;
    Object.defineProperty(objectStorePrototype, "put", {
      configurable: true,
      writable: true,
      value: function (this: IDBObjectStore, ...args: unknown[]) {
        if (this.name === targetStoreName && this.transaction.mode === "readwrite") {
          Object.defineProperty(objectStorePrototype, "put", {
            configurable: true,
            writable: true,
            value: originalPut,
          });
          throw new DOMException("Simulated storage quota failure", "QuotaExceededError");
        }
        return Reflect.apply(originalPut, this, args) as IDBRequest;
      },
    });
  }, objectStoreName);
}

test("opens the fictional household and completes a task", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await expect(page.getByRole("heading", { name: /today’s rhythm/i })).toBeVisible();
  const task = page.locator(".widget-tasks").getByRole("button", { name: /complete feed pepper/i });
  await task.click();
  await expect(page.getByRole("button", { name: /mark incomplete feed pepper/i })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /mark incomplete feed pepper/i })).toBeVisible();
});

test("puts household setup first and keeps the entry path visible at 720p", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const welcome = page.getByRole("main");
  await expect(welcome).toContainText("Household records are stored in this browser profile.");
  await expect(welcome).toContainText("Export a backup in Settings before switching browsers or clearing browser data.");
  const privacyNote = page.locator(".privacy-note");
  await expect(privacyNote).toBeVisible();
  const privacyBox = await privacyNote.boundingBox();
  expect(privacyBox).not.toBeNull();
  expect(privacyBox!.y).toBeGreaterThanOrEqual(0);
  expect(privacyBox!.y + privacyBox!.height).toBeLessThanOrEqual(720);
  const setup = page.getByRole("button", { name: "Set up my household" });
  await expect(setup).toHaveClass(/primary-button/);
  const setupBox = await setup.boundingBox();
  expect(setupBox).not.toBeNull();
  expect(setupBox!.y).toBeGreaterThanOrEqual(0);
  expect(setupBox!.y + setupBox!.height).toBeLessThanOrEqual(720);

  await setup.click();
  await expect(page.getByRole("heading", { name: "Who shares this wall?" })).toBeVisible();
  const backBox = await page.getByRole("button", { name: "Back" }).boundingBox();
  expect(backBox).not.toBeNull();
  expect(backBox!.y).toBeGreaterThanOrEqual(0);
  expect(backBox!.y + backBox!.height).toBeLessThanOrEqual(720);
});

test("keeps the schedule save action visible at 720p", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await page.getByRole("button", { name: "Add to Schedule", exact: true }).click();

  const save = page.getByRole("button", { name: "Save item" });
  const saveBox = await save.boundingBox();
  expect(saveBox).not.toBeNull();
  expect(saveBox!.y).toBeGreaterThanOrEqual(0);
  expect(saveBox!.y + saveBox!.height).toBeLessThanOrEqual(720);
  await save.click();
  await expect(page.getByRole("alert")).toHaveText("Add a title for this schedule item.");
});

test("prioritizes the corkboard ahead of secondary Today sections", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await expect(page.getByRole("heading", { name: /today’s rhythm/i })).toBeVisible();

  const board = page.locator(".open-corkboard");
  const attentionRail = page.locator(".corkboard-view > .attention-rail");
  const guideCard = page.locator(".corkboard-view > .guide-pinned-card");
  const [boardBox, attentionBox, guideBox] = await Promise.all([
    board.boundingBox(),
    attentionRail.boundingBox(),
    guideCard.boundingBox(),
  ]);

  expect(boardBox).not.toBeNull();
  expect(attentionBox).not.toBeNull();
  expect(guideBox).not.toBeNull();
  expect(boardBox!.y).toBeLessThan(attentionBox!.y);
  expect(boardBox!.y).toBeLessThan(guideBox!.y);
  await expect(page.getByRole("button", { name: /Inbox 3 items needing attention/i })).toBeVisible();

  const viewport = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
  if (viewport.width >= 1280) {
    // Today now gives the pinboard first use of the wall height. The complete
    // schedule stays available below it, while the next action fits at a glance.
    await expect(page.locator(".widget-schedule").getByRole("button", { name: /Taco night/i })).toBeVisible();
    const spotlight = page.locator(".pinboard-focus");
    const spotlightBox = await spotlight.boundingBox();
    expect(spotlightBox).not.toBeNull();
    expect(spotlightBox!.y + spotlightBox!.height).toBeLessThanOrEqual(viewport.height);
    await expect(page.locator(".kitchen-pinboard .kitchen-note").nth(1)).toBeVisible();
  }
});

test("opens the eight-person testing household and exposes the expanded navigation", async ({
  page,
}) => {
  await page.getByRole("button", { name: /8-person sample/i }).click();
  await expect(page.getByText("The River House · Test Bench")).toBeVisible();
  await expect(page.getByRole("button", { name: "Today", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Calendar", exact: true })).toBeVisible();
  await visit(page, "Calendar");
  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
  await expect(page.getByText("Sun", { exact: true })).toBeVisible();
  await visit(page, "People");
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible();
  await expect(page.getByLabel("Name for Zuri")).toBeVisible();
});

test("shows weekly schedule items and recurring routines in Week", async ({ page }) => {
  await page.getByRole("button", { name: /8-person sample/i }).click();
  await visit(page, "Week");

  await expect(page.getByRole("heading", { name: "Week" })).toBeVisible();
  const visibleWeek = page.locator(".week-grid-card:visible, .week-agenda-card:visible");
  await expect(visibleWeek).toBeVisible();
  await expect(visibleWeek.getByText("Morning reset", { exact: true }).first()).toBeVisible();
  await expect(visibleWeek.getByText("School drop-off", { exact: true }).first()).toBeVisible();
});

test("completes and skips routine occurrences without deleting the routine", async ({ page }) => {
  await page.getByRole("button", { name: /8-person sample/i }).click();
  await visit(page, "Lists");

  await page.getByLabel("Routine title").fill("Morning reset test");
  await page.getByRole("button", { name: "Add routine", exact: true }).click();
  const completedRoutine = page.locator(".settings-card").filter({ hasText: "Morning reset test" }).first();
  await expect(completedRoutine).toBeVisible();

  await visit(page, "Week");
  const completedTask = page.locator(".task-event:visible").filter({ hasText: "Morning reset test" }).first();
  await expect(completedTask).toBeVisible();
  await completedTask.click();
  await expect(completedTask).toHaveClass(/is-complete/);

  await page.reload();
  await visit(page, "Week");
  await expect(page.locator(".task-event:visible").filter({ hasText: "Morning reset test" }).first()).toHaveClass(/is-complete/);

  await visit(page, "Lists");
  await page.getByLabel("Routine title").fill("Evening reset test");
  await page.getByRole("button", { name: "Add routine", exact: true }).click();
  const skippedRoutine = page.locator(".settings-card").filter({ hasText: "Evening reset test" }).filter({ hasText: "Repeats daily" }).first();
  await skippedRoutine.getByRole("button", { name: "Skip today", exact: true }).click();
  await expect(skippedRoutine).toBeVisible();

  await visit(page, "Week");
  const todayWeekSection = page.locator(".week-day-column.is-today:visible, .week-agenda-day.is-today:visible");
  await expect(todayWeekSection.filter({ hasText: "Evening reset test" }).locator(".task-event")).toHaveCount(0);
  await visit(page, "Lists");
  await expect(page.locator(".settings-card").filter({ hasText: "Evening reset test" })).toBeVisible();
});

test("creates and persists a household list item", async ({ page }) => {
  await page.getByRole("button", { name: /8-person sample/i }).click();
  await visit(page, "Lists");

  await page.getByLabel("List title").fill("Grocery run");
  await page.getByLabel("List type").selectOption("grocery");
  await page.getByRole("button", { name: "Add list", exact: true }).click();
  const list = page.locator(".household-list-card").filter({ hasText: "Grocery run" });
  await list.getByLabel("Add item to Grocery run").fill("Milk");
  await list.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(list.getByText("Milk", { exact: true })).toBeVisible();
  const milk = list.getByRole("checkbox", { name: "Milk", exact: true });
  await milk.click();
  await expect(milk).toBeChecked();

  await page.reload();
  await visit(page, "Lists");
  const restoredList = page.locator(".household-list-card").filter({ hasText: "Grocery run" });
  await expect(restoredList.getByRole("checkbox", { name: "Milk", exact: true })).toBeChecked();
});

test("plans a meal and promotes its ingredients to groceries", async ({ page }) => {
  await page.getByRole("button", { name: /8-person sample/i }).click();
  await visit(page, "Lists");

  await page.getByLabel("Meal name").fill("Tacos");
  await page.getByLabel("Meal ingredients").fill("Tortillas, Beans");
  await page.getByRole("button", { name: "Add meal", exact: true }).click();
  const meal = page.locator(".meal-plan-row").filter({ hasText: "Tacos" });
  await expect(meal).toBeVisible();
  await meal.getByRole("button", { name: "Add ingredients", exact: true }).click();
  const groceries = page.locator(".household-list-card").filter({ hasText: "Groceries" });
  await expect(groceries.getByText("Tortillas", { exact: true })).toBeVisible();
  await expect(groceries.getByText("Beans", { exact: true })).toBeVisible();

  await page.reload();
  await visit(page, "Lists");
  await expect(page.locator(".meal-plan-row").filter({ hasText: "Tacos" })).toBeVisible();
  await expect(page.locator(".household-list-card").filter({ hasText: "Groceries" }).getByText("Beans", { exact: true })).toBeVisible();

  await page.locator(".meal-plan-row").filter({ hasText: "Tacos" }).getByRole("button", { name: "Remove meal Tacos", exact: true }).click();
  await expect(page.locator(".meal-plan-row").filter({ hasText: "Tacos" })).toHaveCount(0);
  await expect(page.locator(".household-list-card").filter({ hasText: "Groceries" }).getByText("Beans", { exact: true })).toBeVisible();
  await page.reload();
  await visit(page, "Lists");
  await expect(page.locator(".meal-plan-row").filter({ hasText: "Tacos" })).toHaveCount(0);
  await expect(page.locator(".household-list-card").filter({ hasText: "Groceries" }).getByText("Beans", { exact: true })).toBeVisible();
});

test("persists a local display schedule and rotates selected photos", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await visit(page, "Settings");
  await page.getByLabel("Enable display schedule").check();
  await page.getByLabel("Sleep starts").fill("00:00");
  await page.getByLabel("Sleep ends").fill("00:00");
  await page.getByLabel("Focus starts").fill("00:00");
  await page.getByLabel("Focus ends").fill("23:59");
  await expect(page.getByText(/Current mode:/i)).toBeVisible();
  await visit(page, "Today");
  await expect(page.getByRole("status").filter({ hasText: "Focus hours" })).toBeVisible();

  await visit(page, "Photos");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  await page.locator('input[type="file"]').setInputFiles([
    { name: "first.png", mimeType: "image/png", buffer: png },
    { name: "second.png", mimeType: "image/png", buffer: png },
  ]);
  await expect(page.getByText("2 local photos", { exact: true })).toBeVisible();
  await page.reload();
  await visit(page, "Photos");
  await expect(page.getByText("2 local photos", { exact: true })).toBeVisible();
  await visit(page, "Settings");
  await expect(page.getByLabel("Enable display schedule")).toBeChecked();
});

test("offers an explicit browser storage request without changing household data", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "storage", {
      configurable: true,
      value: {
        estimate: async () => ({ usage: 0, quota: 1_000_000 }),
        persisted: async () => false,
        persist: async () => true,
      },
    });
  });
  await visit(page, "Settings");
  await expect(page.getByText(/has not marked OpenWall storage as persistent/i)).toBeVisible();
  await page.getByRole("button", { name: "Ask this browser to protect storage" }).click();
  await expect(page.getByText(/browser granted the request/i)).toBeVisible();
  await visit(page, "Today");
  await expect(page.getByRole("heading", { name: /today’s rhythm/i })).toBeVisible();
  await expect(page.locator(".widget-tasks").getByRole("button", { name: /complete feed pepper/i })).toBeVisible();
});

test("creates a blank household and adds a task", async ({ page }) => {
  await page.getByRole("button", { name: /set up my household/i }).click();

  const householdName = page.getByLabel("Household name");
  await page.getByRole("button", { name: /create our board/i }).click();
  const householdError = page.getByRole("alert").filter({ hasText: "Give your household a name." });
  await expect(householdError).toBeVisible();
  const householdErrorId = await householdError.getAttribute("id");
  expect(householdErrorId).toBeTruthy();
  await expect(householdName).toHaveAttribute("aria-invalid", "true");
  await expect(householdName).toHaveAttribute("aria-describedby", householdErrorId!);
  await expect(householdName).toBeFocused();

  await page.getByLabel("Household name").fill("The Test Home");
  await page.getByRole("button", { name: /create our board/i }).click();
  const firstMember = page.getByPlaceholder("Your name");
  await expect(page.getByRole("alert").filter({ hasText: "Add at least two household members." })).toBeVisible();
  await expect(firstMember).toHaveAttribute("aria-invalid", "true");
  await expect(firstMember).toBeFocused();

  await page.getByPlaceholder("Your name").fill("Alex");
  await page.getByPlaceholder("Another person").fill("Sam");
  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.id = "test-scroll-spacer";
    spacer.style.height = "1200px";
    document.body.appendChild(spacer);
    window.scrollTo(0, 600);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(600);
  await page.getByRole("button", { name: /create our board/i }).click();
  await expect(page.getByText("The Test Home")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.evaluate(() => document.querySelector("#test-scroll-spacer")?.remove());
  await page.getByRole("button", { name: "Add task" }).click();
  const taskTitle = page.getByLabel("What needs doing?");
  await page.getByRole("button", { name: "Save task" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Add a title for this task." })).toBeVisible();
  await expect(taskTitle).toHaveAttribute("aria-invalid", "true");
  await expect(taskTitle).toBeFocused();
  await taskTitle.fill("Test the wall");

  await failNextIndexedDbPut(page, "tasks");
  await page.getByRole("button", { name: "Save task" }).click();
  const taskDialog = page.getByRole("dialog", { name: "Add a household task" });
  const persistenceError = taskDialog.getByRole("alert");
  await expect(persistenceError).toContainText(/couldn’t complete this change in browser storage/i);
  await expect(taskDialog.getByText("Test the wall", { exact: true })).toHaveCount(0);
  await expect(taskTitle).toHaveValue("Test the wall");

  await page.getByRole("button", { name: "Save task" }).click();
  await expect(page.locator(".widget-tasks").getByText("Test the wall", { exact: true })).toBeVisible();
  await expect(taskDialog).toHaveCount(0);

  await visit(page, "Calendar");
  await page.getByRole("button", { name: "Add event", exact: true }).click();
  const eventTitle = page.getByLabel("What’s happening?");
  await page.getByRole("button", { name: "Save item" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Add a title for this schedule item." })).toBeVisible();
  await expect(eventTitle).toHaveAttribute("aria-invalid", "true");
  await expect(eventTitle).toBeFocused();
});

test("adds a card ready for direct manipulation", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await page.getByRole("button", { name: "Add to board" }).click();
  await page.locator(".widget-picker").getByRole("button", { name: /sticky note/i }).click();
  await expect(page.getByText("Add your note here")).toBeVisible();

  const addedNote = page.getByRole("article").filter({ hasText: "Add your note here" });
  await expect(
    addedNote.getByRole("button", { name: "Move note card", exact: true }),
  ).toBeVisible();
  await expect(
    addedNote.getByRole("button", { name: "Make note card larger", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Arrange", exact: true })).toHaveCount(0);

  await page.reload();
  await expect(page.getByText("Add your note here")).toBeVisible();
});

test("contains modal focus, disables the background, and restores each opener", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await visit(page, "Settings");

  const eraseTrigger = page.getByRole("button", { name: /erase household/i });
  await eraseTrigger.click();
  const eraseDialog = page.getByRole("dialog", { name: /erase this household/i });
  const closeEraseDialog = eraseDialog.getByRole("button", { name: "Close dialog" });
  await expect(closeEraseDialog).toBeFocused();
  await expect
    .poll(() =>
      page
        .locator(".sidebar")
        .evaluate((element) => Boolean(element.closest("[inert]"))),
    )
    .toBe(true);
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("hidden");

  await page.keyboard.press("Shift+Tab");
  await expect(eraseDialog.getByRole("button", { name: "Erase everything", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(closeEraseDialog).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(eraseDialog).toBeHidden();
  await expect(eraseTrigger).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("");

  await visit(page, "Today");
  const trayTrigger = page.getByRole("button", { name: "Add to board", exact: true });
  await trayTrigger.click();
  const tray = page.getByRole("dialog", { name: "Add something to the board" });
  const closeTray = tray.getByRole("button", { name: "Close widget tray" });
  await expect(closeTray).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(tray.getByRole("button", { name: /weather/i })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(tray).toBeHidden();
  await expect(trayTrigger).toBeFocused();

  const countdownTrigger = page.getByRole("button", { name: "Edit Trip to the beach countdown" });
  await countdownTrigger.click();
  const countdownDialog = page.getByRole("dialog", { name: "Edit countdown" });
  const countdownTitle = countdownDialog.getByLabel("What are we counting down to?");
  await expect(countdownTitle).toBeFocused();
  await countdownTitle.fill("   ");
  await countdownDialog.getByRole("button", { name: "Save countdown" }).click();
  await expect(countdownDialog.getByRole("alert").filter({ hasText: "Please provide a title for the countdown." })).toBeVisible();
  await expect(countdownTitle).toHaveAttribute("aria-invalid", "true");
  await expect(countdownTitle).toBeFocused();
  await countdownTitle.fill("Trip to the beach");
  await expect(countdownTitle).not.toHaveAttribute("aria-invalid", "true");
  await page.keyboard.press("Escape");
  await expect(countdownDialog).toBeHidden();
  await expect(countdownTrigger).toBeFocused();

  await visit(page, "Settings");
  const tourTrigger = page.getByRole("button", { name: "Replay tour", exact: true });
  await tourTrigger.click();
  const tourDialog = page.getByRole("dialog", { name: /home’s calm center/i });
  await expect(tourDialog.getByRole("button", { name: "Next", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(tourDialog).toBeHidden();
  await expect(tourTrigger).toBeFocused();
});

test("adds and persists a configured local weather card", async ({ page }) => {
  await page.route("https://geocoding-api.open-meteo.com/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        results: [
          {
            id: 4347778,
            name: "Baltimore",
            latitude: 39.2904,
            longitude: -76.6122,
            timezone: "America/New_York",
            country: "United States",
            admin1: "Maryland",
          },
        ],
      }),
    }),
  );
  await page.route("https://api.open-meteo.com/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        timezone: "America/New_York",
        current: {
          time: "2026-09-14T12:00",
          temperature_2m: 72,
          apparent_temperature: 71,
          weather_code: 1,
          is_day: 1,
          wind_speed_10m: 4,
        },
        daily: {
          time: ["2026-09-14", "2026-09-15", "2026-09-16", "2026-09-17", "2026-09-18"],
          weather_code: [1, 2, 3, 61, 80],
          temperature_2m_max: [76, 78, 74, 70, 73],
          temperature_2m_min: [61, 63, 60, 58, 59],
          precipitation_probability_max: [10, 20, 35, 70, 45],
        },
      }),
    }),
  );

  // Playwright page routes do not intercept requests fulfilled by a service
  // worker. Start this network-mocked scenario without the app-shell worker.
  await page.evaluate(async () => {
    const registrations = await navigator.serviceWorker?.getRegistrations();
    await Promise.all((registrations ?? []).map((registration) => registration.unregister()));
  });
  await page.reload();

  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await page.getByRole("button", { name: "Add to board" }).click();
  await page.locator(".widget-picker").getByRole("button", { name: /weather plan around the forecast/i }).click();

  const weather = page.locator('[data-widget-id^="weather-"]');
  await expect(weather.getByRole("button", { name: "Set location" })).toBeVisible();
  await weather.getByRole("button", { name: "Set location" }).click();
  const dialog = page.getByRole("dialog", { name: "Weather location" });
  const locationSearch = dialog.getByLabel("Search for a city or town");
  await locationSearch.fill("B");
  await dialog.getByRole("button", { name: /search places/i }).click();
  await expect(dialog.getByRole("alert").filter({ hasText: "Enter at least two letters to search for a place." })).toBeVisible();
  await expect(locationSearch).toHaveAttribute("aria-invalid", "true");
  await expect(locationSearch).toBeFocused();
  await locationSearch.fill("Baltimore");
  await dialog.getByRole("button", { name: /search places/i }).click();
  await dialog.getByRole("button", { name: /Baltimore.*Maryland/i }).click();

  await expect(weather.getByRole("heading", { name: "Baltimore" })).toBeVisible();
  await expect(weather.getByText("72°F", { exact: true })).toBeVisible();
  await expect(weather.getByText("Forecast via Open-Meteo", { exact: false })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.reload();
  const savedWeather = page.locator('[data-widget-id^="weather-"]');
  await expect(savedWeather.getByRole("heading", { name: "Baltimore" })).toBeVisible();
  await expect(savedWeather.getByText("72°F", { exact: true })).toBeVisible();
});

test("keeps mobile navigation reachable and remembers offline readiness", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return;
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
  });
  const offlineTip = page.getByRole("status", { name: "Offline ready" });
  if (await offlineTip.isVisible()) {
    await offlineTip.getByRole("button", { name: "Dismiss offline ready" }).click();
  }
  await visit(page, "Settings");

  await expect(page.getByRole("heading", { name: "Install & connectivity" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Each browser is its own OpenWall" }),
  ).toBeVisible();
  await expect(page.getByText(/phones do not sync with each other/i)).toBeVisible();
  await expect(page.getByText(/clearing site data or removing browser storage/i)).toBeVisible();
  await expect(page.getByText("Offline app files are ready")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("openwall-offline-ready-v1")))
    .toBe("true");

  await expect(page.getByText("Offline app files are ready")).toBeVisible();
  await page.reload();
  await visit(page, "Settings");
  await expect(page.getByText("Offline app files are ready")).toBeVisible();
});

test("fills the desktop navigation rail to the viewport", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  for (const viewport of [
    { width: 1920, height: 1080 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    const rail = page.locator(".sidebar");
    const railBox = await rail.boundingBox();
    expect(railBox).not.toBeNull();
    expect(railBox!.height).toBeGreaterThanOrEqual(viewport.height - 1);
    await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Guide", exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  }
});

test("keeps the entire Calendar page readable in portrait and compact layouts", async ({
  page,
}) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  for (const viewport of [
    { width: 990, height: 994 },
    { width: 768, height: 1024 },
    { width: 834, height: 1194 },
    { width: 1024, height: 768 },
    { width: 1280, height: 800 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(viewport);
    await visit(page, "Calendar");

    const metrics = await page.locator(".calendar-card").evaluate((card) => {
      const grid = card.querySelector<HTMLElement>(".calendar-grid");
      const firstDay = card.querySelector<HTMLElement>(".calendar-day");
      const toolbar = card.querySelector<HTMLElement>(".calendar-toolbar");
      if (!grid || !firstDay || !toolbar) return null;
      const cardBox = card.getBoundingClientRect();
      const gridBox = grid.getBoundingClientRect();
      const dayBox = firstDay.getBoundingClientRect();
      const gridStyle = getComputedStyle(grid);
      const cardStyle = getComputedStyle(card);
      return {
        cardWidth: cardBox.width,
        gridWidth: gridBox.width,
        dayWidth: dayBox.width,
        toolbarWidth: toolbar.getBoundingClientRect().width,
        cardColumnCount: cardStyle.gridTemplateColumns.trim().split(/\s+/).length,
        gridColumnCount: gridStyle.gridTemplateColumns.trim().split(/\s+/).length,
      };
    });

    const pageSections = await page.locator(".settings-view").evaluate((view) => {
      const viewBox = view.getBoundingClientRect();
      const sections = [
        ...view.querySelectorAll<HTMLElement>(
          ":scope > .calendar-card, :scope > .selected-day-card, :scope > .upcoming-card",
        ),
      ].map((section) => {
        const box = section.getBoundingClientRect();
        return { width: box.width, top: box.top, bottom: box.bottom };
      });
      return { width: viewBox.width, sections };
    });

    expect(metrics).not.toBeNull();
    expect(pageSections.sections, `${viewport.width}px Calendar sections`).toHaveLength(3);
    const sectionWidth = pageSections.sections[0].width;
    for (const [index, section] of pageSections.sections.entries()) {
      expect(section.width, `${viewport.width}px section ${index + 1} width`).toBeCloseTo(
        sectionWidth,
        1,
      );
      if (index > 0) {
        expect(
          section.top,
          `${viewport.width}px section ${index + 1} separation`,
        ).toBeGreaterThanOrEqual(pageSections.sections[index - 1].bottom);
      }
    }
    expect(sectionWidth, `${viewport.width}px Calendar content width`).toBeGreaterThan(
      pageSections.width * 0.8,
    );
    expect(metrics!.cardColumnCount, `${viewport.width}px card columns`).toBe(1);
    expect(metrics!.gridColumnCount, `${viewport.width}px month columns`).toBe(7);
    expect(metrics!.gridWidth, `${viewport.width}px calendar width`).toBeGreaterThan(
      metrics!.cardWidth * 0.8,
    );
    expect(metrics!.toolbarWidth, `${viewport.width}px toolbar width`).toBeGreaterThan(
      metrics!.cardWidth * 0.8,
    );
    expect(metrics!.dayWidth, `${viewport.width}px day cell width`).toBeGreaterThan(30);
    await expectNoHorizontalOverflow(page);
  }
});

test("keeps the People management page readable on narrow screens", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  for (const viewport of [
    { width: 990, height: 994 },
    { width: 768, height: 1024 },
    { width: 834, height: 1194 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await visit(page, "People");

    const metrics = await page.locator(".settings-view").evaluate((view) => {
      const addCard = view.querySelector<HTMLElement>(".add-person-card");
      const addCopy = addCard?.querySelector<HTMLElement>(":scope > div");
      const addInput = addCard?.querySelector<HTMLElement>(":scope > input");
      const addButton = addCard?.querySelector<HTMLElement>(":scope > button");
      const addStyle = addCard ? getComputedStyle(addCard) : null;
      const cards = [
        ...view.querySelectorAll<HTMLElement>(":scope > .settings-grid > .settings-card"),
      ].map((card) => {
        const box = card.getBoundingClientRect();
        return { width: box.width, top: box.top, bottom: box.bottom };
      });
      return {
        addColumns: addStyle?.gridTemplateColumns.trim().split(/\s+/).length ?? 0,
        addCopyWidth: addCopy?.getBoundingClientRect().width ?? 0,
        addInputWidth: addInput?.getBoundingClientRect().width ?? 0,
        addButtonWidth: addButton?.getBoundingClientRect().width ?? 0,
        cards,
      };
    });

    expect(metrics.addColumns, `${viewport.width}px add-member columns`).toBe(
      viewport.width <= 760 ? 1 : 3,
    );
    expect(metrics.addCopyWidth, `${viewport.width}px add-member copy`).toBeGreaterThan(120);
    expect(metrics.addInputWidth, `${viewport.width}px add-member input`).toBeGreaterThan(120);
    expect(metrics.addButtonWidth, `${viewport.width}px add-member button`).toBeGreaterThan(100);
    expect(metrics.cards.length, `${viewport.width}px People cards`).toBeGreaterThan(2);
    await expectNoHorizontalOverflow(page);
  }
});

test("keeps Rewards profile actions visibly separated", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  for (const viewport of [
    { width: 990, height: 994 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await visit(page, "Rewards");
    const row = page.locator(".reward-profile-card .button-row").first();
    await expect(row).toHaveCSS("display", /flex|grid/);
    const buttons = row.getByRole("button");
    const firstBox = await buttons.nth(0).boundingBox();
    const secondBox = await buttons.nth(1).boundingBox();
    expect(firstBox).not.toBeNull();
    expect(secondBox).not.toBeNull();
    expect(
      secondBox!.x - (firstBox!.x + firstBox!.width),
      `${viewport.width}px action gap`,
    ).toBeGreaterThanOrEqual(8);
    await expectNoHorizontalOverflow(page);
  }
});

test("keeps Today widget text readable across appearance modes", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  const readWidgetContrast = async () =>
    page.evaluate(() => {
      type Rgba = [number, number, number, number];
      const parseColor = (value: string): Rgba | null => {
        const match = value.match(/rgba?\(([^)]+)\)/);
        if (!match) return null;
        const parts = match[1].split(",").map((part) => Number.parseFloat(part.trim()));
        if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) return null;
        return [parts[0], parts[1], parts[2], parts[3] ?? 1];
      };
      const composite = (foreground: Rgba, background: Rgba): Rgba => {
        const alpha = foreground[3] + background[3] * (1 - foreground[3]);
        if (alpha === 0) return [0, 0, 0, 0];
        return [
          (foreground[0] * foreground[3] + background[0] * background[3] * (1 - foreground[3])) /
            alpha,
          (foreground[1] * foreground[3] + background[1] * background[3] * (1 - foreground[3])) /
            alpha,
          (foreground[2] * foreground[3] + background[2] * background[3] * (1 - foreground[3])) /
            alpha,
          alpha,
        ];
      };
      const luminance = (color: Rgba) =>
        color.slice(0, 3).reduce((total, channel, index) => {
          const normalized = channel / 255;
          return (
            total +
            (normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4) *
              [0.2126, 0.7152, 0.0722][index]
          );
        }, 0);
      const contrast = (foreground: Rgba | null, background: Rgba | null) => {
        if (!foreground || !background) return 0;
        const light = luminance(foreground);
        const dark = luminance(background);
        return (Math.max(light, dark) + 0.05) / (Math.min(light, dark) + 0.05);
      };
      const colorOf = (selector: string, property: "color" | "backgroundColor") => {
        const element = document.querySelector(selector);
        return element ? parseColor(getComputedStyle(element)[property]) : null;
      };
      const scheduleBackground = colorOf(".widget-schedule .widget-content", "backgroundColor");
      const tasksBackground = colorOf(".widget-tasks .widget-content", "backgroundColor");
      const taskRow = colorOf(".widget-tasks .cork-task-list button", "backgroundColor");
      const primaryAction = colorOf(".widget-schedule .widget-heading button", "backgroundColor");
      const memberControl = colorOf(".board-people button", "backgroundColor");
      const countdownBackground = colorOf(".widget-countdown .widget-content", "backgroundColor");
      const effectiveTaskRow =
        taskRow && tasksBackground ? composite(taskRow, tasksBackground) : null;
      return {
        scheduleTitle: contrast(
          colorOf(".widget-schedule .mini-timeline strong", "color"),
          scheduleBackground,
        ),
        scheduleTime: contrast(
          colorOf(".widget-schedule .mini-timeline time", "color"),
          scheduleBackground,
        ),
        scheduleKicker: contrast(
          colorOf(".widget-schedule .widget-heading span", "color"),
          scheduleBackground,
        ),
        taskTitle: contrast(
          colorOf(".widget-tasks .cork-task-list button", "color"),
          effectiveTaskRow,
        ),
        taskKicker: contrast(
          colorOf(".widget-tasks .widget-heading span", "color"),
          tasksBackground,
        ),
        primaryAction: contrast(
          colorOf(".widget-schedule .widget-heading button", "color"),
          primaryAction,
        ),
        memberControl: contrast(colorOf(".board-people button", "color"), memberControl),
        countdownMeta: contrast(
          colorOf(".widget-countdown .countdown-target-date", "color"),
          countdownBackground,
        ),
      };
    });

  const assertReadable = async () => {
    const contrast = await readWidgetContrast();
    for (const [label, ratio] of Object.entries(contrast)) {
      expect(ratio, `${label} contrast ratio`).toBeGreaterThanOrEqual(4.5);
    }
  };

  await visit(page, "Settings");
  await page.getByRole("radio", { name: /^dark/i }).click();
  await visit(page, "Today");
  await assertReadable();

  await visit(page, "Settings");
  await page.getByRole("radio", { name: /^light/i }).click();
  await visit(page, "Today");
  await assertReadable();

  await visit(page, "Settings");
  await page.getByRole("radio", { name: /ocean mist/i }).click();
  await visit(page, "Today");
  await assertReadable();

  await visit(page, "Settings");
  await page.getByRole("radio", { name: /^dark/i }).click();
  await visit(page, "Today");
  await assertReadable();
});

test("keeps every primary view within iPad portrait and landscape widths", async ({ page }) => {
  const viewports = [
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 834, height: 1194 },
    { width: 1194, height: 834 },
  ];

  await page.getByRole("button", { name: /explore a sample home/i }).click();

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await visit(page, "Today");
    await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Guide", exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await visit(page, "Guide");
    await expectNoHorizontalOverflow(page);

    await visit(page, "Settings");
    await expectNoHorizontalOverflow(page);
  }
});

test("keeps dense dashboard sections separated and unlocks the extra widgets", async ({ page }) => {
  await page.setViewportSize({ width: 990, height: 994 });
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  await visit(page, "History");
  const filter = page.locator(".history-card .filter-row");
  const history = page.locator(".history-card .cork-task-list");
  const filterBox = await filter.boundingBox();
  const historyBox = await history.boundingBox();
  expect(filterBox).not.toBeNull();
  expect(historyBox).not.toBeNull();
  expect(historyBox!.y).toBeGreaterThanOrEqual(filterBox!.y + filterBox!.height);
  await expectNoHorizontalOverflow(page);

  await visit(page, "Rewards");
  await page.getByRole("button", { name: "View plan" }).first().click();
  await expect(page.getByRole("heading", { name: "Your household, your way." })).toBeVisible();

  await page.getByRole("button", { name: "Add to board" }).click();
  await page.getByRole("button", { name: /clock live time and date/i }).click();
  await expect(page.getByText("Right now", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add to board" }).click();
  await page.getByRole("button", { name: /mini calendar a month on the board/i }).click();
  await expect(page.getByText("This month")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("reorders cards by dragging in the responsive board", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  const board = page.locator(".open-corkboard");
  const schedule = board.locator('[data-widget-id="schedule"]');
  const tasks = board.locator('[data-widget-id="tasks"]');
  const scheduleGrip = schedule.getByRole("button", {
    name: "Move schedule card",
    exact: true,
  });
  await schedule.hover();
  const taskBox = await tasks.boundingBox();
  const gripBox = await scheduleGrip.boundingBox();
  expect(taskBox).not.toBeNull();
  expect(gripBox).not.toBeNull();

  // Keep the drop point inside the emulated tablet viewport. The stacked
  // board can extend below the fold, so scroll while the pointer is held to
  // keep both the drag start and the eventual pointerup reliable.
  const viewport = page.viewportSize();
  const scrollDelta = Math.max(
    0,
    taskBox!.y + taskBox!.height / 2 - ((viewport?.height ?? 1194) - 100),
  );

  await scheduleGrip.hover();
  await page.waitForTimeout(100);
  const liveGripBox = await scheduleGrip.boundingBox();
  expect(liveGripBox).not.toBeNull();
  await page.mouse.move(liveGripBox!.x + liveGripBox!.width / 2, liveGripBox!.y + liveGripBox!.height / 2);
  await page.mouse.down();
  await expect(schedule).toHaveClass(/is-dragging/);
  await page.evaluate((delta) => window.scrollBy(0, delta), scrollDelta);
  const visibleTaskBox = await tasks.boundingBox();
  expect(visibleTaskBox).not.toBeNull();
  const dropY = Math.min(
    visibleTaskBox!.y + visibleTaskBox!.height - 10,
    (viewport?.height ?? 1194) - 12,
  );
  expect(dropY).toBeGreaterThan(visibleTaskBox!.y + visibleTaskBox!.height / 2);
  await page.mouse.move(visibleTaskBox!.x + visibleTaskBox!.width / 2, dropY, {
    steps: 8,
  });
  await page.mouse.up();

  await expect
    .poll(() =>
      board
        .locator("[data-widget-id]")
        .evaluateAll((cards) => cards.map((card) => card.getAttribute("data-widget-id"))),
    )
    .toEqual(["welcome", "tasks", "schedule", "note", "meal", "countdown", "photo"]);
});

test("offers reliable responsive manipulation controls and persists their changes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  const board = page.locator(".open-corkboard");
  const schedule = board.locator('[data-widget-id="schedule"]');
  const initialHeight = await schedule.evaluate((card) => card.getBoundingClientRect().height);
  const grip = schedule.getByRole("button", { name: "Move schedule card", exact: true });

  await page.mouse.move(1, 1);
  await expect(schedule.locator(".widget-controls")).toHaveCSS("opacity", "0");
  await schedule.click({ position: { x: 12, y: 12 } });
  await expect(schedule.locator(".widget-controls")).toHaveCSS("opacity", "1");
  await grip.click();
  await schedule.getByRole("button", { name: "Lock card", exact: true }).click();
  await expect(grip).toBeDisabled();
  expect(await schedule.evaluate((card) => getComputedStyle(card, "::after").content)).not.toBe(
    "none",
  );
  await schedule.getByRole("button", { name: "Unlock card", exact: true }).click();
  await expect(grip).toBeEnabled();

  await schedule.getByRole("button", { name: "Make schedule card smaller", exact: true }).click();

  await expect
    .poll(() => schedule.evaluate((card) => card.getBoundingClientRect().height))
    .toBeLessThan(initialHeight);

  // Let the IndexedDB layout write settle before exercising reload recovery.
  await page.waitForTimeout(250);
  await page.reload();
  const savedSchedule = page.locator('[data-widget-id="schedule"]');
  await expect
    .poll(() => savedSchedule.evaluate((card) => card.getBoundingClientRect().height))
    .toBeLessThan(initialHeight);
  const note = page.locator('[data-widget-id="note"]');
  await note.click();
  const noteEditor = page.getByRole("dialog", { name: /edit sticky note/i });
  if (await noteEditor.isVisible()) {
    await noteEditor.getByRole("button", { name: "Close dialog" }).click();
  }
  await note.getByRole("button", { name: "Remove note card", exact: true }).click();
  await expect(note).toHaveClass(/is-removing/);
  await expect(page.locator('[data-widget-id="note"]')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-widget-id="note"]')).toHaveCount(0);
});

test("can remove a sticky note from its editor", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  const note = page.locator('[data-widget-id="note"]');
  await note.getByRole("button", { name: "Edit sticky note", exact: true }).click();
  await page.getByRole("button", { name: "Remove note", exact: true }).click();

  await expect(page.getByRole("dialog", { name: /remove sticky note/i })).toBeVisible();
  await page.getByRole("button", { name: "Remove card", exact: true }).click();
  await expect(page.locator('[data-widget-id="note"]')).toHaveCount(0);
});

test("keeps board editor drafts available when a layout save fails", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  const note = page.locator('[data-widget-id="note"]');
  await note.getByRole("button", { name: "Edit sticky note", exact: true }).click();
  const noteEditor = page.getByRole("dialog", { name: "Edit sticky note" });
  const noteDraft = noteEditor.getByRole("textbox");
  await noteDraft.fill("Books are due Friday");
  await failNextIndexedDbPut(page, "boardLayouts");
  await noteEditor.getByRole("button", { name: "Save card" }).click();
  await expect(noteEditor.getByRole("alert")).toContainText(/couldn’t complete this change in browser storage/i);
  await expect(noteDraft).toHaveValue("Books are due Friday");
  await expect(note).toContainText("Library books back by Friday");

  await noteEditor.getByRole("button", { name: "Save card" }).click();
  await expect(noteEditor).toHaveCount(0);
  await expect(note).toContainText("Books are due Friday");

  await page.getByRole("button", { name: /edit trip to the beach countdown/i }).click();
  const countdownEditor = page.getByRole("dialog", { name: "Edit countdown" });
  const countdownTitle = countdownEditor.getByLabel("What are we counting down to?");
  await countdownTitle.fill("Family trip");
  await failNextIndexedDbPut(page, "boardLayouts");
  await countdownEditor.getByRole("button", { name: "Save countdown" }).click();
  await expect(countdownEditor.getByRole("alert")).toContainText(/couldn’t complete this change in browser storage/i);
  await expect(countdownTitle).toHaveValue("Family trip");

  await countdownEditor.getByRole("button", { name: "Save countdown" }).click();
  await expect(countdownEditor).toHaveCount(0);
  await expect(page.locator('[data-widget-id="countdown"]')).toContainText("Family trip");
});

test("moves and resizes cards on a wall-sized board", async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name === "tablet" || testInfo.project.name === "phone",
    "Mouse-drag wall behavior is covered only in desktop wall profiles; touch layouts have separate controls.",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const wallViewport = await page.evaluate(() => ({
    width: window.innerWidth,
    isStacked: window.matchMedia("(max-width: 1279px)").matches,
  }));
  expect(wallViewport).toEqual({ width: 1920, isStacked: false });
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  const schedule = page.locator('[data-widget-id="schedule"]');
  const initialBox = await schedule.boundingBox();
  const grip = schedule.getByRole("button", { name: "Move schedule card", exact: true });
  await schedule.hover();
  await grip.click({ trial: true });
  const gripBox = await grip.boundingBox();
  expect(initialBox).not.toBeNull();
  expect(gripBox).not.toBeNull();

  await page.mouse.move(gripBox!.x + gripBox!.width / 2, gripBox!.y + gripBox!.height / 2);
  await page.mouse.down();
  await expect(schedule).toHaveClass(/is-dragging/);
  await page.mouse.move(gripBox!.x + 90, gripBox!.y - 60, { steps: 6 });
  await page.mouse.up();
  await expect
    .poll(() => schedule.boundingBox())
    .toEqual(
      expect.objectContaining({
        x: expect.any(Number),
        y: expect.any(Number),
      }),
    );
  const movedBox = await schedule.boundingBox();
  expect(movedBox!.x).toBeGreaterThan(initialBox!.x + 30);
  expect(movedBox!.y).toBeLessThan(initialBox!.y - 20);

  await schedule.getByRole("button", { name: "Make schedule card larger", exact: true }).click();
  await expect
    .poll(async () => (await schedule.boundingBox())?.width ?? 0)
    .toBeGreaterThan(movedBox!.width + 30);
  await expect
    .poll(async () => (await schedule.boundingBox())?.height ?? 0)
    .toBeGreaterThan(movedBox!.height + 20);
});

test("reorders stacked cards with keyboard controls and persists after reload", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  const board = page.locator(".open-corkboard");
  const schedule = board.locator('[data-widget-id="schedule"]');
  const trigger = schedule.locator(".widget-position-trigger");
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");

  const controls = schedule.getByRole("group", { name: "Move schedule card without dragging" });
  const later = controls.getByRole("button", { name: "Move schedule card later", exact: true });
  await later.focus();
  await page.keyboard.press("Enter");
  await expect
    .poll(() => board.locator("[data-widget-id]").evaluateAll((cards) => cards.map((card) => card.getAttribute("data-widget-id"))))
    .toEqual(["welcome", "tasks", "schedule", "note", "meal", "countdown", "photo"]);
  await expect(page.locator(".sr-only[role='status']")).toContainText("Position 3 of 7");

  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();
  await page.waitForTimeout(250);
  await page.reload();
  await expect
    .poll(() => page.locator(".open-corkboard [data-widget-id]").evaluateAll((cards) => cards.map((card) => card.getAttribute("data-widget-id"))))
    .toEqual(["welcome", "tasks", "schedule", "note", "meal", "countdown", "photo"]);
});

test("moves wall cards with keyboard controls and clamps to board edges", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.getByRole("button", { name: /explore a sample home/i }).click();

  const schedule = page.locator('.open-corkboard [data-widget-id="schedule"]');
  const trigger = schedule.locator(".widget-position-trigger");
  const leftPosition = () => schedule.evaluate((card) => Number.parseFloat((card as HTMLElement).style.left));
  const topPosition = () => schedule.evaluate((card) => Number.parseFloat((card as HTMLElement).style.top));
  const initialLeft = await leftPosition();
  const initialTop = await topPosition();
  expect(initialLeft).toBe(2);
  expect(initialTop).toBe(23);

  await trigger.focus();
  await page.keyboard.press("Enter");
  const controls = schedule.getByRole("group", { name: "Move schedule card without dragging" });
  const left = controls.getByRole("button", { name: "Move schedule card left", exact: true });
  await left.focus();
  await page.keyboard.press("Enter");
  await expect.poll(leftPosition).toBe(0);
  await expect(left).toBeDisabled();

  const right = controls.getByRole("button", { name: "Move schedule card right", exact: true });
  await right.focus();
  await page.keyboard.press("Enter");
  await expect.poll(leftPosition).toBe(4);

  const up = controls.getByRole("button", { name: "Move schedule card up", exact: true });
  await up.focus();
  await page.keyboard.press("Enter");
  await expect.poll(topPosition).toBe(19);

  await page.waitForTimeout(250);
  await page.reload();
  await expect.poll(leftPosition).toBe(4);
  await expect.poll(topPosition).toBe(19);
});

test("shows settings and requires confirmation before erase", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await visit(page, "Settings");
  await page.getByRole("button", { name: /erase household/i }).click();
  const eraseDialog = page.getByRole("dialog", { name: /erase this household/i });
  await expect(eraseDialog).toBeVisible();
  await expect(eraseDialog.getByText(/routines, lists, meals, rewards, photos, activity history, and board layout/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("The River House")).toBeHidden();
});

test("exports and restores a version 5 backup with its board layout", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await visit(page, "Settings");

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup" }).click();
  const download = await downloadPromise;
  const backupPath = await download.path();
  const backup = JSON.parse(await readFile(backupPath, "utf8")) as {
    schemaVersion: number;
    boardWidgets?: Array<{ id: string }>;
  };
  expect(backup.schemaVersion).toBe(5);
  expect(backup.boardWidgets?.length).toBeGreaterThan(0);
  const firstWidget = backup.boardWidgets?.[0];
  if (!firstWidget) throw new Error("The version 5 backup did not include a board widget.");
  const restoredWidgetId = firstWidget.id;

  await page.getByRole("button", { name: "Load 8-person test bench" }).click();
  const sampleDialog = page.getByRole("dialog", { name: "Load the 8-person test bench?" });
  await sampleDialog.getByRole("button", { name: "Load test bench" }).click();
  await expect(page.getByText("The River House · Test Bench")).toBeVisible();

  await visit(page, "Settings");
  await page.locator('input[type="file"]').setInputFiles(backupPath);
  const restoreDialog = page.getByRole("dialog", { name: "Replace this household?" });
  await expect(restoreDialog).toBeVisible();
  await restoreDialog.getByRole("button", { name: "Restore backup" }).click();

  await visit(page, "Today");
  await expect(page.locator(`[data-widget-id="${restoredWidgetId}"]`)).toBeVisible();
});

test("keeps backup, local refresh, and update actions available in Settings", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await visit(page, "Settings");

  await expect(page.getByRole("heading", { name: "Back up your household" })).toBeVisible();
  const noticesLink = page.getByRole("link", { name: "Third-party software notices" });
  await expect(noticesLink).toHaveAttribute("href", "./third-party-notices.txt");
  const noticesResponse = await page.request.get(
    new URL("./third-party-notices.txt", page.url()).href,
  );
  expect(noticesResponse.ok()).toBeTruthy();
  expect(await noticesResponse.text()).toContain("dexie@4.4.5");
  await expect(page.getByRole("button", { name: "Export backup" })).toBeVisible();
  await page.getByRole("button", { name: "Refresh this browser’s copy" }).click();
  await expect(
    page.locator(".notice").filter({ hasText: /refreshed this browser’s household data/i }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Update app" })).toBeVisible();
  await page.getByRole("button", { name: "Update app" }).click();
  await expect(
    page
      .locator(".notice")
      .filter({ hasText: /up to date|active update service|new version is ready/i }),
  ).toBeVisible();
  await page.context().setOffline(true);
  try {
    await page.waitForFunction(() => !navigator.onLine);
    await page.getByRole("button", { name: "Update app" }).click();
    await expect(
      page.locator(".notice").filter({ hasText: /updates require an internet connection/i }),
    ).toBeVisible();
  } finally {
    await page.context().setOffline(false);
  }
});

test("personalizes the board and keeps appearance on this device", async ({ page }) => {
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await visit(page, "Settings");

  await page.getByRole("radio", { name: /ocean mist/i }).click();
  await page.getByRole("radio", { name: /^dark/i }).click();
  await page.getByRole("radio", { name: /^gentle/i }).click();

  await expect(page.locator("html")).toHaveAttribute("data-color-theme", "ocean-mist");
  await expect(page.locator("html")).toHaveAttribute("data-color-mode", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "gentle");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-color-theme", "ocean-mist");
  await expect(page.locator("html")).toHaveAttribute("data-color-mode", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "gentle");
});

test("reopens the saved household while offline", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Playwright WebKit cannot reliably reload an offline page.");
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  await expect(page.getByRole("heading", { name: /today’s rhythm/i })).toBeVisible();
  await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return;
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: /today’s rhythm/i })).toBeVisible();
  await page.context().setOffline(true);
  try {
    await page.reload();
    await expect(page.getByRole("heading", { name: /today’s rhythm/i })).toBeVisible();
  } finally {
    await page.context().setOffline(false);
  }
});

test("pinboard waits, asks for help, hands off, and verifies without step checkoffs", async ({ page }) => {
  const time = new Date();
  time.setHours(12, 0, 0, 0);
  await page.clock.install({ time });
  await page.reload();
  await page.getByRole("button", { name: /8-person sample/i }).click();
  await page.getByRole("button", { name: /add task/i }).first().click();
  const edit = page.getByRole("dialog");
  await edit.getByLabel("What needs doing?").fill("Kitchen reset test");
  await edit.getByText("More options", { exact: true }).click();
  await edit.getByLabel("Steps or instructions (optional)").fill("Set plates and cups out together.");
  await edit.getByLabel("Needs a parent check").check();
  await edit.getByRole("button", { name: /save task/i }).click();

  const tile = page.locator(".pinboard-task-row:visible").filter({ hasText: "Kitchen reset test" }).first();
  await expect(tile).toContainText("Set plates and cups out together.");
  await tile.getByText("More actions", { exact: true }).click();
  await tile.getByRole("button", { name: "Wait until later" }).click();
  await tile.getByLabel("What should happen next? (optional)").fill("Bring cups out");
  await tile.getByRole("button", { name: "Set reminder" }).click();
  await expect(tile).toContainText("Waiting");
  await page.reload();
  await expect(tile).toContainText("Bring cups out");
  const focus = page.locator(".pinboard-focus");
  await expect(focus).not.toContainText("Kitchen reset test");
  await page.clock.fastForward("31:00");
  await expect(focus).toContainText("Bring cups out");
  await tile.getByText("More actions", { exact: true }).click();
  await tile.getByRole("button", { name: "I need help" }).click();
  await tile.getByLabel("What’s blocking you? (optional)").fill("Cups are too high");
  await tile.getByRole("button", { name: "Ask for help" }).click();

  await expect(focus).toContainText("Cups are too high");
  await focus.getByText("More actions", { exact: true }).click();
  await focus.getByRole("button", { name: "I’ll take it" }).click();
  const person = focus.getByLabel("Who’s taking over?");
  await person.selectOption({ index: 1 });
  await focus.getByRole("button", { name: "Confirm handoff" }).click();
  await expect(tile).toContainText("took over");
  await tile.getByRole("button", { name: "Complete Kitchen reset test" }).click();
  await expect(focus).toContainText("waiting for a parent check");
  await focus.getByRole("button", { name: "Unlock to review" }).click();
  const pin = page.getByRole("dialog", { name: "Create parent PIN" });
  await pin.getByLabel("Choose a parent PIN").fill("2580");
  await pin.getByLabel("Confirm parent PIN").fill("2580");
  await pin.getByRole("button", { name: "Save PIN" }).click();
  await focus.getByRole("button", { name: "Confirm chore" }).click();
  await expect(tile).toContainText("Parent verified");
  await page.reload();
  await expect(tile).toContainText("Verified at");
});

test("a grown-up can accept a request without marking it done", async ({ page }) => {
  await page.getByRole("button", { name: /8-person sample/i }).click();
  await page.getByRole("button", { name: "Ask a grown-up", exact: true }).click();
  const request = page.getByRole("dialog", { name: "Ask a grown-up" });
  const adult = request.getByLabel("Which grown-up?");
  await adult.selectOption({ index: 1 });
  await request.getByLabel("Who’s asking?").selectOption({ index: 1 });
  await request.getByLabel("What needs doing?").fill("Sign the field-trip slip");
  await request.getByRole("button", { name: "Save task" }).click();
  const focus = page.locator(".pinboard-focus");
  await expect(focus).toContainText("Sign the field-trip slip");
  await focus.getByRole("button", { name: "Unlock to accept" }).click();
  const pin = page.getByRole("dialog", { name: "Create parent PIN" });
  await pin.getByLabel("Choose a parent PIN").fill("2580");
  await pin.getByLabel("Confirm parent PIN").fill("2580");
  await pin.getByRole("button", { name: "Save PIN" }).click();
  await focus.getByRole("button", { name: "I’ll handle it" }).click();
  const tile = page.locator(".pinboard-task-row:visible").filter({ hasText: "Sign the field-trip slip" }).first();
  await expect(tile).toContainText("Grown-up accepted");
  await page.reload();
  await expect(tile).toContainText("Grown-up accepted");
  await tile.getByRole("button", { name: "Complete Sign the field-trip slip" }).click();
  await expect(tile).toContainText("Reported done");
});

test("shares the pegboard finish on desktop and keeps labeled mobile navigation", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  const sidebar = page.locator(".sidebar");
  const expand = sidebar.getByRole("button", { name: "Expand navigation" });
  const today = sidebar.getByRole("button", { name: "Today", exact: true });
  const week = sidebar.getByRole("button", { name: "Week", exact: true });
  const board = page.locator(".kitchen-pinboard");
  const boardFinish = await board.evaluate((el) => {
    const style = getComputedStyle(el);
    return [style.backgroundColor, style.backgroundImage, style.backgroundSize];
  });
  expect(boardFinish[1]).toContain("radial-gradient");
  const sidebarFinish = () => sidebar.evaluate((el) => {
    const style = getComputedStyle(el);
    return [style.backgroundColor, style.backgroundImage, style.backgroundSize];
  });
  expect(await sidebarFinish()).toEqual(boardFinish);
  await expect(expand).toHaveAttribute("aria-expanded", "false");
  await expect(today).toHaveAttribute("aria-current", "page");
  await expect(today.locator(".sidebar-label")).toBeHidden();
  await expect(sidebar.getByRole("button", { name: /^Inbox \d+ items? needing attention$/ })).toBeVisible();
  const collapsedWidth = (await sidebar.boundingBox())!.width;
  expect(collapsedWidth).toBeLessThan(95);
  await expand.focus();
  await expand.press("Enter");
  const collapse = sidebar.getByRole("button", { name: "Collapse navigation" });
  await expect(collapse).toBeFocused();
  await expect(collapse).toHaveAttribute("aria-expanded", "true");
  await expect(today.locator(".sidebar-label")).toBeVisible();
  expect(await sidebarFinish()).toEqual(boardFinish);
  expect((await sidebar.boundingBox())!.width).toBeGreaterThan(collapsedWidth);
  await week.click();
  await expect(week).toHaveAttribute("aria-current", "page");
  await expect(collapse).toBeVisible();
  await page.reload();
  await expect(expand).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.setViewportSize({ width: 393, height: 852 });
  await expect(expand).toBeHidden();
  await expect(today.locator(".sidebar-label")).toBeVisible();
  const mobileNav = (await sidebar.boundingBox())!;
  expect(mobileNav.y + mobileNav.height).toBeGreaterThanOrEqual(851);
  await expectNoHorizontalOverflow(page);
});


test("keeps phone destinations in reach and jumps to the full board", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole("button", { name: /explore a sample home/i }).click();
  const phone = page.getByRole("navigation", { name: "Phone navigation" });
  const more = phone.getByRole("button", { name: "More", exact: true });
  for (const name of ["Today", "Lists", "Calendar", "More"]) {
    await expect(phone.getByRole("button", { name, exact: true })).toBeInViewport();
  }
  await expect(phone.getByRole("button", { name: /Inbox/ })).toBeInViewport();
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
  await expect(phone.getByRole("button", { name: "Settings", exact: true })).toBeHidden();
  await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(phone.getByRole("button", { name: "Settings", exact: true })).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await visit(page, "Settings");
  await expect(page.getByRole("heading", { name: "Settings & privacy" })).toBeVisible();
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await visit(page, "Today");
  await expect(page.locator(".mobile-personal-home")).toBeHidden();
  await page.getByRole("group", { name: "Filter board by household member" }).getByRole("button", { name: /Maya/ }).click();
  await expect(page.getByRole("heading", { name: "Maya's plan", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Full board", exact: true }).click();
  const board = page.getByRole("region", { name: "Full corkboard" });
  await expect(board).toBeFocused();
  await expect(board).toBeInViewport();
  await expectNoHorizontalOverflow(page);
});

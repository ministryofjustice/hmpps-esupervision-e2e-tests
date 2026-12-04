import { expect, test } from "@playwright/test";
import { DATA_DASHBOARD_PATH } from "../../data/dashboard/routes";
import {
  STATISTICS_FILTERS,
  STATISTICS_TABS,
  STATISTICS_MONTHLY_SUM_CARD_LABELS,
} from "../../data/dashboard/statisticsDashboard";
import {
  statisticsUpdatedAt,
  statisticsCardSnapshot,
} from "../../support/assertions/dashboard/overallAssertions";
import DashboardJourney from "../../support/journeys/dashboard/dashboardJourney";
import { DashboardPages } from "../../support/pages/dashboard/dashboardPages";
import { assertHasData } from "../../support/utils/dashboard/dashboardTables";
import {
  asYearMonth,
  currentMonth,
  yearMonthsBetween,
  lastCompleteMonths,
} from "../../support/utils/dashboard/yearMonth";

const DEFAULT_FROM = asYearMonth(STATISTICS_FILTERS.defaultFrom);
const ALL_REGIONS = "";

const FEEDBACK_TAB = STATISTICS_TABS.find((tab) => tab.id === "feedback")!;

/** The first real region in the dropdown (not "All regions") */
const firstRegion = async (pages: DashboardPages) => {
  const region = (await pages.overall.regionOptions()).find(
    (option) => option.value !== ALL_REGIONS,
  );
  if (!region) throw new Error("The region filter has no regions to choose");
  return region;
};

/** Opens the Feedback tab and checks whether its tables or the "by region" message show */
const assertFeedbackShown = async (pages: DashboardPages, shown: boolean) => {
  await pages.overall.themeTab(FEEDBACK_TAB).click();
  const panel = pages.overall.themePanel(FEEDBACK_TAB);
  const message = panel.getByText(
    STATISTICS_FILTERS.feedbackUnavailableByRegion,
  );

  if (shown) {
    await expect(message, "feedback should be shown").toHaveCount(0);
    await expect(panel.locator("table").first()).toBeVisible();
  } else {
    await expect(
      message,
      "feedback should be replaced by a message",
    ).toBeVisible();
    await expect(panel.locator("table")).toHaveCount(0);
  }
};

/*
 * Figures are compared using the key data cards: completed, missed,
 * signed up, active and stopped. Where two page loads are compared, the
 * "last updated" time is checked too, so a statistics refresh in between
 * can't cause a false failure.
 */

test.describe("dashboard filters - defaults", () => {
  test("the filter panel is closed until filters are applied", async ({
    page,
  }) => {
    const journey = new DashboardJourney(page);

    const pages = await journey.openOverall();
    await expect(pages.overall.filterPanel()).not.toHaveAttribute("open");

    await journey.openOverall(DEFAULT_FROM, currentMonth());
    await expect(pages.overall.filterPanel()).toHaveAttribute("open");
  });

  test("dates default to August 2025 to this month, with every month in between", async ({
    page,
  }) => {
    const pages = await new DashboardJourney(page).openOverall();
    const everyMonth = yearMonthsBetween(DEFAULT_FROM, currentMonth());

    await pages.overall.assertSelectedRange(DEFAULT_FROM, currentMonth());
    expect(await pages.overall.monthFromOptions(), "From months").toEqual(
      everyMonth,
    );
    expect(await pages.overall.monthToOptions(), "To months").toEqual(
      everyMonth,
    );
  });

  test("region defaults to All regions, then lists each region once in alphabetical order", async ({
    page,
  }) => {
    const pages = await new DashboardJourney(page).openOverall();
    const [first, ...regions] = await pages.overall.regionOptions();
    const names = regions.map((region) => region.label);
    const codes = regions.map((region) => region.value);

    await pages.overall.assertSelectedRegion(ALL_REGIONS);
    expect(first).toEqual({
      value: ALL_REGIONS,
      label: STATISTICS_FILTERS.allRegions,
    });
    expect(regions.length, "no regions to choose from").toBeGreaterThan(0);
    expect(names, "not in alphabetical order").toEqual(
      [...names].sort((a, b) => a.localeCompare(b)),
    );
    expect(new Set(codes).size, "a region is listed twice").toBe(codes.length);
  });
});

test.describe("dashboard filters - dates", () => {
  test("monthly completed and missed counts add up to the total for those months", async ({
    page,
  }) => {
    // If the date filter were ignored, every month would show the full total
    // and the sum would be far too big - so this can't pass by accident
    const journey = new DashboardJourney(page);
    const months = lastCompleteMonths(3);
    const from = months[0];
    const to = months[months.length - 1];

    // 1. The total for the 3 months together
    const rangePages = await journey.openOverall(from, to);
    const updatedAt = await statisticsUpdatedAt(rangePages);
    const total = await statisticsCardSnapshot(rangePages);
    assertHasData(
      STATISTICS_MONTHLY_SUM_CARD_LABELS.map((card) => String(total[card])),
      "the 3 months",
    );

    // 2. Each month on its own, added up
    const sum: Record<string, number> = {};
    for (const month of months) {
      const monthCards = await statisticsCardSnapshot(
        await journey.openOverall(month, month),
      );
      for (const card of STATISTICS_MONTHLY_SUM_CARD_LABELS) {
        sum[card] = (sum[card] ?? 0) + monthCards[card];
      }
    }

    // 3. No refresh happened, and the months add up to the total
    const after = await journey.openOverall(from, to);
    expect(
      await statisticsUpdatedAt(after),
      "statistics refreshed during the test - rerun",
    ).toBe(updatedAt);
    for (const card of STATISTICS_MONTHLY_SUM_CARD_LABELS) {
      expect(sum[card], `${card}: months added up`).toBe(total[card]);
    }
  });

  test("From after To shows an error, keeps the choices, and correcting it shows the figures", async ({
    page,
  }) => {
    const journey = new DashboardJourney(page);
    const end = currentMonth();
    const pages = await journey.openOverall(DEFAULT_FROM, end);
    const region = await firstRegion(pages);

    // Wrong way round, with a region chosen
    await pages.overall.selectRegion(region.value);
    await pages.overall.selectMonthRange(end, DEFAULT_FROM);
    await pages.overall.applyFilters(end, DEFAULT_FROM, region.value);

    await expect(pages.overall.errorSummary()).toContainText(
      STATISTICS_FILTERS.rangeError,
    );
    await pages.overall.assertSelectedRange(end, DEFAULT_FROM);
    await pages.overall.assertSelectedRegion(region.value);

    // Put the dates right
    await pages.overall.selectMonthRange(DEFAULT_FROM, end);
    await pages.overall.applyFilters(DEFAULT_FROM, end, region.value);

    await expect(pages.overall.errorSummary()).toHaveCount(0);
    await pages.overall.assertOnPage();
    await pages.overall.assertSelectedRegion(region.value);
  });

  test("the date error links to the From month", async ({ page }) => {
    const journey = new DashboardJourney(page);
    const end = currentMonth();
    const pages = await journey.openOverall(DEFAULT_FROM, end);

    await pages.overall.selectMonthRange(end, DEFAULT_FROM);
    await pages.overall.applyFilters(end, DEFAULT_FROM);
    await pages.overall
      .errorSummary()
      .getByRole("link", { name: STATISTICS_FILTERS.rangeError })
      .click();

    await expect(
      page.locator(`#${STATISTICS_FILTERS.monthFromId}`),
    ).toBeFocused();
  });
});

test.describe("dashboard filters - region", () => {
  test("all regions add up to the All regions figures", async ({ page }) => {
    // Proves the region filter really filters
    test.setTimeout(600_000);
    const journey = new DashboardJourney(page);
    const end = currentMonth();

    // 1. The national figures
    const national = await journey.openOverall(DEFAULT_FROM, end);
    const updatedAt = await statisticsUpdatedAt(national);
    const expected = await statisticsCardSnapshot(national);
    assertHasData(Object.values(expected).map(String), "national figures");

    // 2. Each region, added up
    const regions = (await national.overall.regionOptions()).filter(
      (option) => option.value !== ALL_REGIONS,
    );
    const sum: Record<string, number> = {};
    for (const region of regions) {
      const regionPages = await journey.openOverall(
        DEFAULT_FROM,
        end,
        region.value,
      );
      await regionPages.overall.assertSelectedRegion(region.value);
      for (const [card, value] of Object.entries(
        await statisticsCardSnapshot(regionPages),
      )) {
        sum[card] = (sum[card] ?? 0) + value;
      }
    }

    // 3. No refresh happened, and the regions add up to national
    const after = await journey.openOverall(DEFAULT_FROM, end);
    expect(
      await statisticsUpdatedAt(after),
      "statistics refreshed during the test - rerun",
    ).toBe(updatedAt);
    expect(sum).toEqual(expected);
  });

  test("choosing a region and then All regions again restores the national figures and feedback", async ({
    page,
  }) => {
    const journey = new DashboardJourney(page);
    const end = currentMonth();
    const pages = await journey.openOverall(DEFAULT_FROM, end);
    const national = await statisticsCardSnapshot(pages);
    const updatedAt = await statisticsUpdatedAt(pages);
    const region = await firstRegion(pages);

    // Choose a region: figures change, feedback is replaced by a message
    await pages.overall.selectRegion(region.value);
    await pages.overall.applyFilters(DEFAULT_FROM, end, region.value);
    await pages.overall.assertSelectedRegion(region.value);
    expect(
      await statisticsCardSnapshot(pages),
      `${region.label} shows the national figures`,
    ).not.toEqual(national);
    await assertFeedbackShown(pages, false);

    // Back to All regions: national figures and feedback return
    await pages.overall.selectRegion(ALL_REGIONS);
    await pages.overall.applyFilters(DEFAULT_FROM, end, ALL_REGIONS);
    await pages.overall.assertSelectedRegion(ALL_REGIONS);
    expect(await statisticsUpdatedAt(pages)).toBe(updatedAt);
    expect(await statisticsCardSnapshot(pages)).toEqual(national);
    await assertFeedbackShown(pages, true);
  });

  test("an unknown region in the link shows All regions without an error", async ({
    page,
  }) => {
    const journey = new DashboardJourney(page);
    const end = currentMonth();
    const national = await journey.openOverall(DEFAULT_FROM, end);
    const expected = await statisticsCardSnapshot(national);
    const updatedAt = await statisticsUpdatedAt(national);

    const pages = await journey.openOverall(
      DEFAULT_FROM,
      end,
      STATISTICS_FILTERS.unknownRegion,
    );

    await expect(pages.overall.errorSummary()).toHaveCount(0);
    await pages.overall.assertSelectedRegion(ALL_REGIONS);
    expect(await statisticsUpdatedAt(pages)).toBe(updatedAt);
    expect(await statisticsCardSnapshot(pages)).toEqual(expected);
    await assertFeedbackShown(pages, true);
  });
});

test.describe("dashboard filters - reset", () => {
  test("reset puts the dates, region and figures back to the defaults", async ({
    page,
  }) => {
    const journey = new DashboardJourney(page);
    const end = currentMonth();
    const defaults = await statisticsCardSnapshot(await journey.openOverall());

    // A complete month and a region with data in it (regions with no data
    // in the chosen dates aren't listed)
    const [month] = lastCompleteMonths(1);
    const region = await firstRegion(await journey.openOverall(month, month));
    const pages = await journey.openOverall(month, month, region.value);
    await pages.overall.assertSelectedRegion(region.value);

    await pages.overall.resetFiltersControl().click();

    await expect(page).toHaveURL(new RegExp(`${DATA_DASHBOARD_PATH}$`));
    await pages.overall.assertSelectedRange(DEFAULT_FROM, end);
    await pages.overall.assertSelectedRegion(ALL_REGIONS);
    expect(await statisticsCardSnapshot(pages)).toEqual(defaults);
  });
});

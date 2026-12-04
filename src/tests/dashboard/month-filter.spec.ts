import { expect, test } from "../../support/utils/dashboard/dashboardTest";
import DashboardJourney from "../../support/journeys/dashboard/dashboardJourney";
import {
  STATISTICS_FILTERS,
  STATISTICS_CARDS,
  STATISTICS_MONTHLY_SUM_CARD_LABELS,
  STATISTICS_TABS,
} from "../../data/dashboard/statisticsDashboard";
import { DATA_DASHBOARD_PATH } from "../../data/dashboard/routes";
import {
  asYearMonth,
  currentMonth,
  lastCompleteMonths,
  yearMonthsBetween,
} from "../../support/utils/dashboard/yearMonth";
import {
  assertHasData,
  assertNoBrokenValues,
} from "../../support/utils/dashboard/dashboardTables";
import {
  statisticsCardSnapshot,
  statisticsCountSnapshot,
  statisticsUpdatedAt,
} from "../../support/assertions/dashboard/overallAssertions";

const DEFAULT_FROM = asYearMonth(STATISTICS_FILTERS.defaultFrom);

test.describe("v2 statistics dashboard filters", () => {
  test("default filters include every month and select all regions", async ({
    page,
  }) => {
    const pages = await new DashboardJourney(page).openOverall();
    const end = currentMonth();

    await pages.overall.openFilters();
    await pages.overall.assertSelectedRange(DEFAULT_FROM, end);
    await pages.overall.assertSelectedRegion("");
    expect(await pages.overall.monthFromOptions()).toEqual(
      yearMonthsBetween(DEFAULT_FROM, end),
    );
    expect(await pages.overall.monthToOptions()).toEqual(
      yearMonthsBetween(DEFAULT_FROM, end),
    );
    expect((await pages.overall.regionOptions())[0]).toEqual({
      value: "",
      label: STATISTICS_FILTERS.allRegions,
    });
  });

  test("completed and missed counts for the last three complete months add up to their range without a statistics refresh", async ({
    page,
  }) => {
    const journey = new DashboardJourney(page);
    const months = lastCompleteMonths(3);
    const [start, end] = months;
    const fullRange = await journey.openOverall(start, end);
    const updatedAt = await statisticsUpdatedAt(fullRange);
    const fullCards = await statisticsCardSnapshot(fullRange);
    const rangeCounts = Object.fromEntries(
      STATISTICS_MONTHLY_SUM_CARD_LABELS.map((label) => [
        label,
        fullCards[label],
      ]),
    );
    assertHasData(
      Object.values(rangeCounts).map(String),
      "completed and missed counts for the three-month range",
    );

    const monthlySums = Object.fromEntries(
      STATISTICS_MONTHLY_SUM_CARD_LABELS.map((label) => [label, 0]),
    );
    for (const month of months) {
      const monthPages = await journey.openOverall(month, month);
      expect(
        await statisticsUpdatedAt(monthPages),
        `statistics refreshed while loading ${month}; monthly counts cannot be reconciled safely`,
      ).toBe(updatedAt);
      const monthCards = await statisticsCardSnapshot(monthPages);
      for (const label of STATISTICS_MONTHLY_SUM_CARD_LABELS) {
        monthlySums[label] += monthCards[label];
      }
    }

    expect(monthlySums).toEqual(rangeCounts);
  });

  test("key data cards across all regions sum to the all-regions figures at a stable update time", async ({
    page,
  }) => {
    test.setTimeout(600_000);
    const journey = new DashboardJourney(page);
    const end = currentMonth();
    const allRegions = await journey.openOverall(DEFAULT_FROM, end);
    const updatedAtBefore = await statisticsUpdatedAt(allRegions);
    const expected = await statisticsCardSnapshot(allRegions);
    assertHasData(Object.values(expected).map(String), "all-region key cards");

    const regions = (await allRegions.overall.regionOptions()).filter(
      (region) => region.value !== "",
    );
    expect(
      regions.length,
      "the region filter should contain regions",
    ).toBeGreaterThan(0);
    const sums = Object.fromEntries(
      STATISTICS_CARDS.map((card) => [card.label, 0]),
    );

    for (const region of regions) {
      const selectedRegion = await journey.openOverall(
        DEFAULT_FROM,
        end,
        region.value,
      );
      await selectedRegion.overall.assertSelectedRegion(region.value);
      const values = await statisticsCardSnapshot(selectedRegion);
      for (const card of STATISTICS_CARDS) {
        sums[card.label] += values[card.label];
      }
    }

    const allRegionsAfter = await journey.openOverall(DEFAULT_FROM, end);
    expect(
      await statisticsUpdatedAt(allRegionsAfter),
      "Statistics regressed during the test",
    ).toBe(updatedAtBefore);
    expect(sums).toEqual(expected);
  });

  test("clearing a selected region restores the all-region values", async ({
    page,
  }) => {
    const journey = new DashboardJourney(page);
    const end = currentMonth();
    const pages = await journey.openOverall(DEFAULT_FROM, end);
    const allRegionUpdatedAt = await statisticsUpdatedAt(pages);
    const allRegionCounts = await statisticsCountSnapshot(pages);
    const selected = (await pages.overall.regionOptions()).find(
      (option) => option.value !== "",
    );
    expect(
      selected,
      "the filter should offer at least one region",
    ).toBeDefined();
    if (!selected) throw new Error("No region options are available");

    await pages.overall.selectRegion(selected.value);
    await pages.overall.selectMonthRange(DEFAULT_FROM, end);
    await pages.overall.applyFilters(DEFAULT_FROM, end, selected.value);
    await pages.overall.assertSelectedRange(DEFAULT_FROM, end);
    await pages.overall.assertSelectedRegion(selected.value);
    const feedbackTab = STATISTICS_TABS.find((tab) => tab.id === "feedback");
    if (!feedbackTab)
      throw new Error("Feedback tab is missing from the catalog");
    await pages.overall.themeTab(feedbackTab).click();
    const feedbackPanel = pages.overall.themePanel(feedbackTab);
    await expect(
      feedbackPanel.getByText(STATISTICS_FILTERS.feedbackUnavailableByRegion, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(feedbackPanel.locator("table.govuk-table")).toHaveCount(0);

    await pages.overall.selectRegion("");
    await pages.overall.applyFilters(DEFAULT_FROM, end, "");
    await pages.overall.assertSelectedRegion("");
    await pages.overall.themeTab(feedbackTab).click();
    await expect(feedbackPanel.locator("table.govuk-table")).toHaveCount(
      feedbackTab.tables.length,
    );
    expect(await statisticsUpdatedAt(pages)).toBe(allRegionUpdatedAt);
    expect(await statisticsCountSnapshot(pages)).toEqual(allRegionCounts);
    await assertNoBrokenValues(page);
  });

  test("an unknown region falls back to all-region values", async ({
    page,
  }) => {
    const journey = new DashboardJourney(page);
    const end = currentMonth();
    const allRegion = await journey.openOverall(DEFAULT_FROM, end);
    const updatedAt = await statisticsUpdatedAt(allRegion);
    const allRegionCounts = await statisticsCountSnapshot(allRegion);

    const unknownRegion = await journey.openOverall(
      DEFAULT_FROM,
      end,
      STATISTICS_FILTERS.unknownRegion,
    );
    await unknownRegion.overall.assertSelectedRegion("");
    expect(await statisticsUpdatedAt(unknownRegion)).toBe(updatedAt);
    expect(await statisticsCountSnapshot(unknownRegion)).toEqual(
      allRegionCounts,
    );
    await assertNoBrokenValues(page);
  });

  test("an invalid month range keeps the region and correcting it clears the error", async ({
    page,
  }) => {
    const journey = new DashboardJourney(page);
    const end = currentMonth();
    const pages = await journey.openOverall(DEFAULT_FROM, end);
    const selected = (await pages.overall.regionOptions()).find(
      (option) => option.value !== "",
    );
    expect(
      selected,
      "the filter should offer at least one region",
    ).toBeDefined();
    if (!selected) throw new Error("No region options are available");

    await pages.overall.selectRegion(selected.value);
    await pages.overall.selectMonthRange(end, DEFAULT_FROM);
    await pages.overall.applyFilters(end, DEFAULT_FROM, selected.value);
    await expect(pages.overall.errorSummary()).toContainText(
      STATISTICS_FILTERS.rangeError,
    );
    await pages.overall.assertSelectedRange(end, DEFAULT_FROM);
    await pages.overall.assertSelectedRegion(selected.value);

    await pages.overall.selectMonthRange(DEFAULT_FROM, end);
    await pages.overall.selectRegion(selected.value);
    await pages.overall.applyFilters(DEFAULT_FROM, end, selected.value);
    await expect(pages.overall.errorSummary()).toHaveCount(0);
    await pages.overall.assertSelectedRange(DEFAULT_FROM, end);
    await pages.overall.assertSelectedRegion(selected.value);
  });

  test("resetting filters restores the default month range and all regions", async ({
    page,
  }) => {
    const end = currentMonth();
    const pages = await new DashboardJourney(page).openOverall(
      DEFAULT_FROM,
      end,
    );
    const selected = (await pages.overall.regionOptions()).find(
      (option) => option.value !== "",
    );
    expect(
      selected,
      "the filter should offer at least one region",
    ).toBeDefined();
    if (!selected) throw new Error("No region options are available");

    await pages.overall.selectMonthRange(end, end);
    await pages.overall.selectRegion(selected.value);
    await pages.overall.applyFilters(end, end, selected.value);
    await pages.overall.assertSelectedRange(end, end);
    await pages.overall.assertSelectedRegion(selected.value);
    await pages.overall.resetFiltersControl().click();
    await page.waitForURL((url) => url.pathname === DATA_DASHBOARD_PATH);

    await pages.overall.openFilters();
    await pages.overall.assertSelectedRange(DEFAULT_FROM, end);
    await pages.overall.assertSelectedRegion("");
  });
});

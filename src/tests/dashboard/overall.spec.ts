import { expect, test } from "../../support/utils/dashboard/dashboardTest";
import DashboardJourney from "../../support/journeys/dashboard/dashboardJourney";
import { STATISTICS_TABS } from "../../data/dashboard/statisticsDashboard";
import {
  assertKeyCardsMatchTables,
  assertPageContent,
  assertPeopleCardsReconcile,
  assertStatisticsTab,
} from "../../support/assertions/dashboard/overallAssertions";

test.describe("v2 statistics dashboard theme tabs", () => {
  test("page shows the headings, last updated time and five key data cards with whole numbers", async ({
    page,
  }) => {
    const pages = await new DashboardJourney(page).openOverall();
    await assertPageContent(page, pages);
  });

  test("eight theme tabs render in order with the first panel open by default", async ({
    page,
  }) => {
    const pages = await new DashboardJourney(page).openOverall();
    expect(await pages.overall.themeTabTargets()).toEqual(
      STATISTICS_TABS.map((tab) => tab.id),
    );
    await expect(page.locator(".govuk-tabs__panel:visible")).toHaveCount(1);
    await expect(pages.overall.themePanel(STATISTICS_TABS[0])).toBeVisible();
  });

  test("key cards match their table values and active plus stopped equals signed up", async ({
    page,
  }) => {
    const pages = await new DashboardJourney(page).openOverall();
    await assertKeyCardsMatchTables(pages);
    await assertPeopleCardsReconcile(pages);
  });

  for (const tab of STATISTICS_TABS) {
    test(`${tab.visibleLabel} tab displays expected tables, rows, values, and formats`, async ({
      page,
    }) => {
      const pages = await new DashboardJourney(page).openOverall();
      await assertStatisticsTab(page, pages, tab);
    });
  }
});

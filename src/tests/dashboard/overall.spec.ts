import { expect, test } from "../../support/utils/dashboard/dashboardTest";
import DashboardJourney from "../../support/journeys/dashboard/dashboardJourney";
import { STATISTICS_TABS } from "../../data/dashboard/statisticsDashboard";
import {
  assertKeyCardsMatchTables,
  assertPageContent,
  assertPeopleCardsReconcile,
  assertStatisticsTab,
} from "../../support/assertions/dashboard/overallAssertions";
test.describe("Dashboard page", () => {
  test("shows the headings, last updated time and key data cards", async ({
    page,
  }) => {
    const pages = await new DashboardJourney(page).openOverall();
    await assertPageContent(page, pages);
  });
  test("shows 8 tabs in the right order, with the first tab open", async ({
    page,
  }) => {
    const pages = await new DashboardJourney(page).openOverall();
    expect(await pages.overall.themeTabTargets()).toEqual(
      STATISTICS_TABS.map((tab) => tab.id),
    );
    await expect(page.locator(".govuk-tabs__panel:visible")).toHaveCount(1);
    await expect(pages.overall.themePanel(STATISTICS_TABS[0])).toBeVisible();
  });
  test("key data cards match the tables and add up", async ({ page }) => {
    const pages = await new DashboardJourney(page).openOverall();
    await assertKeyCardsMatchTables(pages);
    await assertPeopleCardsReconcile(pages);
  });
  for (const tab of STATISTICS_TABS) {
    test(`${tab.visibleLabel} tab shows the right tables and values`, async ({
      page,
    }) => {
      const pages = await new DashboardJourney(page).openOverall();
      await assertStatisticsTab(page, pages, tab);
    });
  }
});

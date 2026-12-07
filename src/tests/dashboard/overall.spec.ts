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
  test("Shows the page title, when the data was last updated, and the 5 headline figures", async ({
    page,
  }) => {
    const pages = await new DashboardJourney(page).openOverall();
    await assertPageContent(page, pages);
  });
  test("Shows the 8 topic tabs in the right order, with the first one open", async ({
    page,
  }) => {
    const pages = await new DashboardJourney(page).openOverall();
    expect(await pages.overall.themeTabTargets()).toEqual(
      STATISTICS_TABS.map((tab) => tab.id),
    );
    await expect(page.locator(".govuk-tabs__panel:visible")).toHaveCount(1);
    await expect(pages.overall.themePanel(STATISTICS_TABS[0])).toBeVisible();
  });
  test("Headline figures match the tables, and people using the service plus people who stopped equals everyone signed up", async ({
    page,
  }) => {
    const pages = await new DashboardJourney(page).openOverall();
    await assertKeyCardsMatchTables(pages);
    await assertPeopleCardsReconcile(pages);
  });
  for (const tab of STATISTICS_TABS) {
    test(`"${tab.visibleLabel}" tab shows all its tables, with numbers, percentages and times displayed correctly`, async ({
      page,
    }) => {
      const pages = await new DashboardJourney(page).openOverall();
      await assertStatisticsTab(page, pages, tab);
    });
  }
});

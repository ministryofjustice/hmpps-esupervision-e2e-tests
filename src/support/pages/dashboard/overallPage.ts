import { expect, type Locator, type Page } from "@playwright/test";
import DashboardBasePage from "../base/dashboardBasePage";
import { DATA_DASHBOARD_HEADING } from "../../../data/dashboard/layoutConstants";
import {
  STATISTICS_CARDS,
  type StatisticsTab,
} from "../../../data/dashboard/statisticsDashboard";
import TotalsTable from "./totalsTable";

export default class OverallPage extends DashboardBasePage {
  constructor(page: Page) {
    super(page, DATA_DASHBOARD_HEADING);
  }

  table(caption: string, scope?: Locator): TotalsTable {
    return new TotalsTable(this.page, caption, scope);
  }

  card(label: string): Locator {
    return this.page.locator(".app-stat-card").filter({ hasText: label });
  }

  cardValue(label: string): Locator {
    return this.card(label).locator(".app-stat-card__value");
  }

  themeTab(tab: StatisticsTab): Locator {
    return this.page.locator(`.govuk-tabs__tab[href="#${tab.id}"]`);
  }

  themePanel(tab: StatisticsTab): Locator {
    return this.page.locator(`.govuk-tabs__panel#${tab.id}`);
  }

  async themeTabTargets(): Promise<string[]> {
    return this.page
      .locator(".govuk-tabs__list .govuk-tabs__tab")
      .evaluateAll((tabs) =>
        tabs.map((tab) => tab.getAttribute("href")?.replace(/^#/, "") ?? ""),
      );
  }

  async assertOnPage(): Promise<void> {
    await super.assertOnPage();
    await expect(
      this.page.getByRole("heading", { name: "Key data at a glance" }),
    ).toBeVisible();
    await expect(this.page.locator(".app-stat-card")).toHaveCount(
      STATISTICS_CARDS.length,
    );
  }
}

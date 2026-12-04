import { expect, type Locator, type Page } from "@playwright/test";
import BasePage from "./basePage";
import { type YearMonth } from "../../utils/dashboard/yearMonth";
import {
  STATISTICS_FILTERS,
  STATISTICS_PAGE,
} from "../../../data/dashboard/statisticsDashboard";

export default abstract class DashboardBasePage extends BasePage {
  protected readonly heading: string | RegExp;

  constructor(page: Page, heading: string | RegExp) {
    super(page);
    this.heading = heading;
  }

  pageHeading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  async assertOnPage(): Promise<void> {
    await expect(this.pageHeading()).toContainText(this.heading);
  }

  lastUpdated(): Locator {
    return this.page.locator("p", {
      hasText: STATISTICS_PAGE.updatedAtPrefix,
    });
  }

  errorSummary(): Locator {
    return this.page.locator(".govuk-error-summary");
  }

  private monthFromSelect(): Locator {
    return this.getByID(STATISTICS_FILTERS.monthFromId);
  }

  private monthToSelect(): Locator {
    return this.getByID(STATISTICS_FILTERS.monthToId);
  }

  regionSelect(): Locator {
    return this.getByID(STATISTICS_FILTERS.regionId);
  }

  async regionOptions(): Promise<{ value: string; label: string }[]> {
    return this.regionSelect()
      .locator("option")
      .evaluateAll((options) =>
        options.map((option) => ({
          value: (option as HTMLOptionElement).value,
          label: (option.textContent ?? "").trim(),
        })),
      );
  }

  filterPanel(): Locator {
    return this.filterDisclosure();
  }

  private filterDisclosure(): Locator {
    return this.page.locator("details").filter({
      has: this.page.getByText(STATISTICS_FILTERS.detailsSummary, {
        exact: true,
      }),
    });
  }

  async openFilters(): Promise<void> {
    const disclosure = this.filterDisclosure();
    if (
      !(await disclosure.evaluate((node) => (node as HTMLDetailsElement).open))
    ) {
      await disclosure.locator("summary").click();
    }
  }

  async monthFromOptions(): Promise<string[]> {
    return this.monthFromSelect()
      .locator("option")
      .evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value),
      );
  }

  async monthToOptions(): Promise<string[]> {
    return this.monthToSelect()
      .locator("option")
      .evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value),
      );
  }

  private applyFiltersButton(): Locator {
    return this.page.getByRole("button", {
      name: STATISTICS_FILTERS.apply,
    });
  }

  resetFiltersControl(): Locator {
    return this.page.getByRole("button", {
      name: STATISTICS_FILTERS.reset,
    });
  }

  async selectMonthRange(from: YearMonth, to: YearMonth): Promise<void> {
    await this.openFilters();
    await this.monthFromSelect().selectOption(from);
    await this.monthToSelect().selectOption(to);
  }

  async selectRegion(region: string): Promise<void> {
    await this.openFilters();
    await this.regionSelect().selectOption(region);
  }

  async applyFilters(
    from: YearMonth,
    to: YearMonth,
    region?: string,
  ): Promise<void> {
    await this.applyFiltersButton().click();
    await this.page.waitForURL(
      (url) =>
        url.searchParams.get(STATISTICS_FILTERS.monthFromId) === from &&
        url.searchParams.get(STATISTICS_FILTERS.monthToId) === to &&
        (region === undefined ||
          url.searchParams.get(STATISTICS_FILTERS.regionId) === region ||
          (region === "" &&
            !url.searchParams.has(STATISTICS_FILTERS.regionId))),
    );
  }

  async assertSelectedRange(from: YearMonth, to: YearMonth): Promise<void> {
    await expect(this.monthFromSelect()).toHaveValue(from);
    await expect(this.monthToSelect()).toHaveValue(to);
  }

  async assertSelectedRegion(region: string): Promise<void> {
    await expect(this.regionSelect()).toHaveValue(region);
  }
}

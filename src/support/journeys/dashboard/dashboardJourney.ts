import { expect, test, type Page } from "@playwright/test";
import { env } from "../../../config/env";
import { DashboardPages } from "../../pages/dashboard/dashboardPages";
import { DATA_DASHBOARD_PATH } from "../../../data/dashboard/routes";
import { STATISTICS_FILTERS } from "../../../data/dashboard/statisticsDashboard";
import { type YearMonth } from "../../utils/dashboard/yearMonth";
import { DASHBOARD_STORAGE_STATE } from "../../utils/paths";
import SignInPage from "../../pages/base/signInPage";

const baseUrl = (): string => env.dashboardUrl();

export default class DashboardJourney {
  readonly pages: DashboardPages;

  constructor(private readonly page: Page) {
    this.pages = new DashboardPages(page);
  }

  async submitSignIn(username: string, password: string): Promise<void> {
    await expect(this.page).toHaveTitle(/HMPPS Digital Services - Sign in/);
    await this.page.fill("#username,#j_username", username);
    await this.page.fill("#password,#j_password", password);
    await this.page.click("#submit");
  }

  async signIn(): Promise<DashboardPages> {
    await test.step("Sign in and open the data dashboard", async () => {
      await this.gotoDashboard();
      await new SignInPage(this.page).completeSignIn();
      await this.pages.overall.assertOnPage();
      await this.page.context().storageState({ path: DASHBOARD_STORAGE_STATE });
    });
    return this.pages;
  }

  private url(
    path: string,
    monthFrom?: YearMonth,
    monthTo?: YearMonth,
    region?: string,
  ): string {
    if (!monthFrom && !monthTo && region === undefined) return path;
    const params = new URLSearchParams();
    if (monthFrom)
      params.set(STATISTICS_FILTERS.monthFromQueryParam, monthFrom);
    if (monthTo) params.set(STATISTICS_FILTERS.monthToQueryParam, monthTo);
    if (region !== undefined)
      params.set(STATISTICS_FILTERS.regionQueryParam, region);
    return `${path}?${params.toString()}`;
  }

  async gotoDashboard(): Promise<void> {
    await this.page.goto(new URL(DATA_DASHBOARD_PATH, baseUrl()).toString());
  }

  async openOverall(
    monthFrom?: YearMonth,
    monthTo?: YearMonth,
    region?: string,
    options: { expectData?: boolean } = {},
  ): Promise<DashboardPages> {
    await this.page.goto(
      new URL(
        this.url(DATA_DASHBOARD_PATH, monthFrom, monthTo, region),
        baseUrl(),
      ).toString(),
    );
    if (options.expectData !== false) {
      await this.pages.overall.assertOnPage();
    }
    return this.pages;
  }
}

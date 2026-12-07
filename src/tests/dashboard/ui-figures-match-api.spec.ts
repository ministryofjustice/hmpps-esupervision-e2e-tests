import { expect, test } from "../../support/utils/dashboard/dashboardTest";
import DashboardJourney from "../../support/journeys/dashboard/dashboardJourney";
import { DashboardPages } from "../../support/pages/dashboard/dashboardPages";
import { getToken } from "../../api/auth";
import { assertOk, authHeader, withApiContext } from "../../api/apiHelper";
import {
  lastCompleteMonths,
  type YearMonth,
} from "../../support/utils/dashboard/yearMonth";
import { statisticsCardSnapshot } from "../../support/assertions/dashboard/overallAssertions";

/*
 * Checks the dashboard shows exactly what the stats API returns.
 *
 * The dashboard reads the API when the page loads, so the test and the page
 * always see the same data, whether or not the overnight statistics job has
 * run. The API is read before and after the page, so if the job runs during
 * the test it stops with a clear message instead of a false failure.
 *
 * This proves the page shows the API's figures correctly. Whether the API's
 * figures are right is checked manually against the database.
 */

interface StatsBlock {
  signedUp: number;
  activeUsers: number;
  inactiveUsers: number;
  completedCheckins: number;
  notCompletedOnTime: number;
  pctSignedUpOfTotal: number;
  pctCompletedCheckins: number;
  pctExpiredCheckins: number;
  medianHoursToComplete: number;
  p90HoursToComplete: number;
  delayedSubmissions: number;
  feedbackTotal?: number;
}

interface ProviderStatsBlock extends StatsBlock {
  providerCode: string;
  providerDescription: string | null;
}

interface StatsResponse {
  total: StatsBlock;
  providers: ProviderStatsBlock[];
}

const NO_REGION_DATA_MESSAGE =
  "There is no data available for the selected region and date range.";

/** The API's "to" month is exclusive, so the dashboard asks for the month after */
const monthAfter = (month: YearMonth): string => {
  const [year, monthNumber] = month.split("-").map(Number);
  return monthNumber === 12
    ? `${year + 1}-01`
    : `${year}-${String(monthNumber + 1).padStart(2, "0")}`;
};

const getStatsFromApi = async (
  from: YearMonth,
  to: YearMonth,
): Promise<StatsResponse> => {
  const token = await getToken();
  return withApiContext(async (api) => {
    const response = await api.get(
      `/v2/stats?fromMonth=${from}&toMonth=${monthAfter(to)}`,
      { headers: authHeader(token) },
    );
    await assertOk(response, "Get dashboard stats");
    return (await response.json()) as StatsResponse;
  });
};

/** Same formatting as the dashboard */
const asPercentage = (fraction: number): string =>
  `${(fraction * 100).toFixed(2)}%`;

const asTime = (hours: number): string => {
  const totalSeconds = Math.round(hours * 3600);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${h}h ${m}m ${s}s`;
};

const cellText = async (
  pages: DashboardPages,
  caption: string,
  row: string,
  column: "total" | "percentage",
): Promise<string> => {
  const table = pages.overall.table(caption);
  const cell =
    column === "total" ? table.totalCell(row) : table.percentageCell(row);
  return ((await cell.textContent()) ?? "").replace(/\s+/g, " ").trim();
};

/** Compares the page with one block of API figures (all regions or one region) */
const assertPageMatchesApi = async (
  pages: DashboardPages,
  api: StatsBlock,
): Promise<void> => {
  // The 5 headline figures
  expect(await statisticsCardSnapshot(pages), "headline figures").toEqual({
    "check ins completed": api.completedCheckins,
    "check ins missed": api.notCompletedOnTime,
    "people signed up to the service": api.signedUp,
    "people actively using the service": api.activeUsers,
    "people who have stopped using the service": api.inactiveUsers,
  });

  // Percentages
  const people = "People signed up and using the service";
  const checkins = "Number of check ins completed and missed";
  expect(
    await cellText(
      pages,
      people,
      "Number of people signed up to the service",
      "percentage",
    ),
    "percentage of people signed up",
  ).toBe(asPercentage(api.pctSignedUpOfTotal));
  expect(
    await cellText(
      pages,
      checkins,
      "Number of check ins completed",
      "percentage",
    ),
    "percentage of check ins completed",
  ).toBe(asPercentage(api.pctCompletedCheckins));
  expect(
    await cellText(pages, checkins, "Number of check ins missed", "percentage"),
    "percentage of check ins missed",
  ).toBe(asPercentage(api.pctExpiredCheckins));

  // Completion times
  const times = "How long it takes people to complete check ins";
  expect(
    await cellText(pages, times, "Median time to complete check ins", "total"),
    "median time",
  ).toBe(asTime(api.medianHoursToComplete));
  expect(
    await cellText(
      pages,
      times,
      "Time it takes 90% of check ins to be completed",
      "total",
    ),
    "90% time",
  ).toBe(asTime(api.p90HoursToComplete));
  expect(
    await cellText(
      pages,
      times,
      "Number of check ins taking over 12 hours to complete",
      "total",
    ),
    "check ins taking over 12 hours",
  ).toBe(String(api.delayedSubmissions));
};

test.describe("Dashboard matches the stats API", () => {
  test("Shows the same national figures as the stats API", async ({ page }) => {
    const [month] = lastCompleteMonths(1);
    const before = await getStatsFromApi(month, month);

    const pages = await new DashboardJourney(page).openOverall(month, month);
    await assertPageMatchesApi(pages, before.total);
    expect(
      await cellText(
        pages,
        "Number of responses to the feedback form",
        "Number of responses",
        "total",
      ),
      "number of feedback responses",
    ).toBe(String(before.total.feedbackTotal));

    const after = await getStatsFromApi(month, month);
    expect(after, "statistics refreshed during the test - rerun").toEqual(
      before,
    );
  });

  test("Shows the same figures for a region as the stats API", async ({
    page,
  }) => {
    const [month] = lastCompleteMonths(1);
    const before = await getStatsFromApi(month, month);
    const region = before.providers.find((provider) => provider.signedUp > 0);
    if (!region) throw new Error(`No region has data in ${month}`);

    const pages = await new DashboardJourney(page).openOverall(
      month,
      month,
      region.providerCode,
    );
    await pages.overall.assertSelectedRegion(region.providerCode);
    await assertPageMatchesApi(pages, region);

    const after = await getStatsFromApi(month, month);
    expect(after, "statistics refreshed during the test - rerun").toEqual(
      before,
    );
  });
  test("A region with no data for the chosen month stays selected and says there is no data", async ({
    page,
  }) => {
    // Use the API to find a region that has data overall but none in one month
    const months = lastCompleteMonths(6);
    const overall = await getStatsFromApi(months[0], months[months.length - 1]);
    let found: { month: YearMonth; region: ProviderStatsBlock } | undefined;
    for (const month of months) {
      const monthStats = await getStatsFromApi(month, month);
      const region = overall.providers.find(
        (provider) =>
          !monthStats.providers.some(
            (withData) => withData.providerCode === provider.providerCode,
          ),
      );
      if (region) {
        found = { month, region };
        break;
      }
    }
    test.skip(!found, "Every region has data in each of the last 6 months");
    if (!found) return;

    const pages = await new DashboardJourney(page).openOverall(
      found.month,
      found.month,
      found.region.providerCode,
    );

    await pages.overall.assertSelectedRegion(found.region.providerCode);
    await expect(page.getByText(NO_REGION_DATA_MESSAGE)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Key data at a glance" }),
    ).toHaveCount(0);
  });
});

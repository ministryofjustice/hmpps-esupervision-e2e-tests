import { expect, test } from "../../support/utils/dashboard/dashboardTest";
import DashboardJourney from "../../support/journeys/dashboard/dashboardJourney";
import { DashboardPages } from "../../support/pages/dashboard/dashboardPages";
import { getToken } from "../../api/auth";
import { assertOk, authHeader, withApiContext } from "../../api/apiHelper";
import {
  lastCompleteMonths,
  type YearMonth,
} from "../../support/utils/dashboard/yearMonth";
import { parseCount } from "../../support/utils/dashboard/dashboardStatsValues";
import { statisticsCardSnapshot } from "../../support/assertions/dashboard/overallAssertions";
/*
 * Checks the dashboard shows exactly what the stats API returns.
 *
 * The dashboard reads the API when the page loads, so the test and the page
 * always see the same data, whether or not the overnight statistics job has
 * run. The API is read again after the page loads, so if the job runs during
 * the test it stops with a clear message instead of a misleading failure.
 */

interface StatsBlock {
  signedUp: number;
  activeUsers: number;
  inactiveUsers: number;
  completedCheckins: number;
  notCompletedOnTime: number;
  pctActiveUsers: number;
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

/** The figures only, regions sorted by code (the API returns them in no fixed order) */
const figuresOnly = (stats: StatsResponse) => {
  const pick = (block: StatsBlock) => ({
    signedUp: block.signedUp,
    activeUsers: block.activeUsers,
    inactiveUsers: block.inactiveUsers,
    completedCheckins: block.completedCheckins,
    notCompletedOnTime: block.notCompletedOnTime,
    pctActiveUsers: block.pctActiveUsers,
    pctCompletedCheckins: block.pctCompletedCheckins,
    pctExpiredCheckins: block.pctExpiredCheckins,
    medianHoursToComplete: block.medianHoursToComplete,
    p90HoursToComplete: block.p90HoursToComplete,
    delayedSubmissions: block.delayedSubmissions,
    feedbackTotal: block.feedbackTotal,
  });
  return {
    total: pick(stats.total),
    regions: [...stats.providers]
      .sort((a, b) => a.providerCode.localeCompare(b.providerCode))
      .map((region) => ({ code: region.providerCode, ...pick(region) })),
  };
};

/** Reads the API again after the page loads - if the figures changed, the statistics job ran mid-test */
const assertFiguresUnchanged = async (
  api: StatsResponse,
  month: YearMonth,
): Promise<void> => {
  const again = await getStatsFromApi(month, month);
  expect(
    figuresOnly(again),
    "statistics changed while the test was running - rerun",
  ).toEqual(figuresOnly(api));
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
      "Number of people actively using the service",
      "percentage",
    ),
    "percentage of people actively using the service",
  ).toBe(asPercentage(api.pctActiveUsers));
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
    parseCount(
      await cellText(
        pages,
        times,
        "Number of check ins taking over 12 hours to complete",
        "total",
      ),
    ),
    "check ins taking over 12 hours",
  ).toBe(api.delayedSubmissions);
};

test.describe("Dashboard matches the stats API", () => {
  test("Shows the same national figures as the stats API", async ({ page }) => {
    const [month] = lastCompleteMonths(1);
    const api = await getStatsFromApi(month, month);

    const pages = await new DashboardJourney(page).openOverall(month, month);
    await assertFiguresUnchanged(api, month);

    await assertPageMatchesApi(pages, api.total);
    expect(
      parseCount(
        await cellText(
          pages,
          "Number of responses to the feedback form",
          "Number of responses",
          "total",
        ),
      ),
      "number of feedback responses",
    ).toBe(api.total.feedbackTotal);
  });

  test("Shows the same figures for a region as the stats API", async ({
    page,
  }) => {
    const [month] = lastCompleteMonths(1);
    const api = await getStatsFromApi(month, month);
    const region = api.providers.find(
      (provider) =>
        provider.signedUp !== 0 ||
        provider.activeUsers !== 0 ||
        provider.inactiveUsers !== 0 ||
        provider.completedCheckins !== 0 ||
        provider.notCompletedOnTime !== 0,
    );
    if (!region) throw new Error(`No region has data in ${month}`);

    const pages = await new DashboardJourney(page).openOverall(
      month,
      month,
      region.providerCode,
    );
    await assertFiguresUnchanged(api, month);
    await pages.overall.assertSelectedRegion(region.providerCode);
    await assertPageMatchesApi(pages, region);
  });
});

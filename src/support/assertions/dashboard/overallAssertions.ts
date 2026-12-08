import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "../../utils/dashboard/dashboardTest";
import { DashboardPages } from "../../pages/dashboard/dashboardPages";
import {
  assertNoBrokenValues,
  rowNamed,
  type RowValue,
} from "../../utils/dashboard/dashboardTables";
import { parseCount } from "../../utils/dashboard/dashboardStatsValues";
import { assertPercentageMatchesCount } from "../../utils/dashboard/dashboardTables";
import {
  STATISTICS_CARDS,
  STATISTICS_DURATION_OR_NOT_AVAILABLE,
  STATISTICS_FORMATS,
  STATISTICS_NOT_AVAILABLE,
  STATISTICS_PAGE,
  STATISTICS_PEOPLE_CARD_RELATION,
  STATISTICS_TABS,
  STATISTICS_TIME_ORDER,
  type StatisticsTab,
  type StatisticsTable,
  FEEDBACK_RESPONSES_RULES,
} from "../../../data/dashboard/statisticsDashboard";
export const assertStatisticsTab = async (
  page: Page,
  pages: DashboardPages,
  tab: StatisticsTab,
): Promise<void> => {
  await test.step(`"${tab.visibleLabel}" tab displays its configured tables`, async () => {
    const themeTab = pages.overall.themeTab(tab);
    await expect(themeTab).toContainText(tab.visibleLabel);
    await themeTab.click();
    const panel = pages.overall.themePanel(tab);
    await expect(panel).toBeVisible();
    const visiblePanels = page.locator(".govuk-tabs__panel:visible");
    await expect(visiblePanels).toHaveCount(1);
    await expect(visiblePanels).toHaveAttribute("id", tab.id);
    await expect(panel.locator("h2")).toContainText(
      `${tab.heading}, tab ${tab.position} of ${STATISTICS_TABS.length}`,
    );
    const panelTables = panel.locator("table.govuk-table");
    await expect(panelTables).toHaveCount(tab.tables.length);
    for (const spec of tab.tables) {
      await test.step(`"${spec.caption}" table has the expected rows and formats`, async () => {
        const table = pages.overall.table(spec.caption, panel);
        await expect(table.locator(), `${spec.caption} table`).toBeVisible();
        expect(
          await table.columnHeadings(),
          `${spec.caption} headings`,
        ).toEqual(["", spec.valueHeading, spec.percentageHeading]);
        expect(await table.rowLabels(), `${spec.caption} rows`).toEqual(
          spec.rows.map((row) => row.label),
        );
        const rowValues = await table.rowValues();
        for (const row of spec.rows) {
          const value = table.totalCell(row.label);
          if (row.valueFormat === "notAvailable") {
            await expect(value, `${spec.caption} / ${row.label}`).toHaveText(
              STATISTICS_NOT_AVAILABLE,
            );
          } else if (row.valueFormat === "duration") {
            await expect(value, `${spec.caption} / ${row.label}`).toHaveText(
              STATISTICS_DURATION_OR_NOT_AVAILABLE,
            );
          } else {
            await expect(value, `${spec.caption} / ${row.label}`).toHaveText(
              STATISTICS_FORMATS[row.valueFormat],
            );
          }
          const percentage = table.percentageCell(row.label);
          if (row.percentageFormat === "notAvailable") {
            await expect(
              percentage,
              `${spec.caption} / ${row.label} percentage`,
            ).toHaveText(STATISTICS_NOT_AVAILABLE);
          } else if (row.percentageFormat === "blank") {
            await expect(
              percentage,
              `${spec.caption} / ${row.label} percentage`,
            ).toHaveText("No percentage");
          } else {
            await expect(
              percentage,
              `${spec.caption} / ${row.label} percentage`,
            ).toHaveText(
              row.percentageFormat === "percentageMayBeNegative"
                ? STATISTICS_FORMATS.percentageMayBeNegative
                : STATISTICS_FORMATS.percentage,
            );
            let denominator: number;
            if (spec.percentageDenominatorRows?.length) {
              denominator = spec.percentageDenominatorRows.reduce(
                (sum, label) =>
                  sum +
                  parseCount(rowNamed(rowValues, label, spec.caption).total),
                0,
              );
            } else if (spec.percentageDenominatorTable) {
              const {
                caption,
                row: totalRow,
                minusRow,
              } = spec.percentageDenominatorTable;
              const total = parseCount(
                await pages.overall
                  .table(caption)
                  .totalCell(totalRow)
                  .innerText(),
              );
              denominator = minusRow
                ? total -
                  parseCount(rowNamed(rowValues, minusRow, spec.caption).total)
                : total;
            } else {
              throw new Error(
                `${spec.caption} / ${row.label} has a percentage but no denominator is configured`,
              );
            }
            assertPercentageMatchesCount(
              rowNamed(rowValues, row.label, spec.caption),
              denominator,
              spec.caption,
            );
          }
        }
        if (FEEDBACK_RESPONSES_RULES[spec.caption]) {
          await assertAnswersAddUpToResponses(pages, spec, rowValues);
        }
      });
    }
    if (tab.id === "time") {
      await assertP90TimeNotBelowMedian(pages);
    }
    await assertNoBrokenValues(page);
  });
};
const FEEDBACK_RESPONSES_TABLE = "Number of responses to the feedback form";
const FEEDBACK_RESPONSES_ROW = "Number of responses";
const NOT_ANSWERED = "Not answered";
const assertAnswersAddUpToResponses = async (
  pages: DashboardPages,
  spec: StatisticsTable,
  rowValues: RowValue[],
): Promise<void> => {
  const responses = parseCount(
    await pages.overall
      .table(FEEDBACK_RESPONSES_TABLE)
      .totalCell(FEEDBACK_RESPONSES_ROW)
      .innerText(),
  );
  const notAnswered = parseCount(
    rowNamed(rowValues, NOT_ANSWERED, spec.caption).total,
  );
  const answerRows = rowValues.filter((row) => row.label !== NOT_ANSWERED);
  const answered = answerRows.reduce(
    (sum, row) => sum + parseCount(row.total),
    0,
  );
  const counted = answered + notAnswered;
  switch (FEEDBACK_RESPONSES_RULES[spec.caption]) {
    case "everyResponse":
      expect(
        counted,
        `${spec.caption}: answers + Not answered (${counted}) should equal the ${responses} responses`,
      ).toBe(responses);
      break;
    case "atMostResponses":
      expect(
        counted,
        `${spec.caption}: answers + Not answered (${counted}) can't be more than the ${responses} responses`,
      ).toBeLessThanOrEqual(responses);
      break;
    case "multipleChoice":
      expect(
        counted,
        `${spec.caption}: every response should be counted at least once (${counted} counted, ${responses} responses)`,
      ).toBeGreaterThanOrEqual(responses);
      expect(
        answered,
        `${spec.caption}: more answers (${answered}) than ${responses} responses x ${answerRows.length} options`,
      ).toBeLessThanOrEqual(responses * answerRows.length);
      break;
  }
};
/** Headings, last updated time and the five key data cards. Checked once, not in every tab test. */
export const assertPageContent = async (
  page: Page,
  pages: DashboardPages,
): Promise<void> => {
  await expect(
    page.getByRole("heading", { name: STATISTICS_PAGE.keyDataHeading }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: STATISTICS_PAGE.themesHeading }),
  ).toBeVisible();
  await expect(pages.overall.lastUpdated()).toContainText(
    STATISTICS_PAGE.updatedAtFormat,
  );
  for (const card of STATISTICS_CARDS) {
    await expect(
      pages.overall.card(card.label),
      `${card.label} card should be visible`,
    ).toBeVisible();
    await expect(
      pages.overall.cardValue(card.label),
      `${card.label} should be formatted as a whole-number count`,
    ).toHaveText(STATISTICS_FORMATS[card.valueFormat]);
  }
};
export const statisticsCountSnapshot = async (
  pages: DashboardPages,
): Promise<Record<string, string>> => {
  const counts: Record<string, string> = {};
  const text = async (cell: Locator) =>
    ((await cell.textContent()) ?? "").replace(/\s+/g, " ").trim();
  for (const card of STATISTICS_CARDS) {
    counts[`card:${card.label}`] = await text(
      pages.overall.cardValue(card.label),
    );
  }
  for (const tab of STATISTICS_TABS) {
    const panel = pages.overall.themePanel(tab);
    for (const spec of tab.tables) {
      const table = pages.overall.table(spec.caption, panel);
      for (const row of spec.rows.filter(
        (candidate) =>
          candidate.valueFormat === "count" ||
          candidate.valueFormat === "countMayBeNegative",
      )) {
        counts[`${tab.id}:${spec.caption}:${row.label}`] = await text(
          table.totalCell(row.label),
        );
      }
    }
  }
  return counts;
};
export const statisticsCardSnapshot = async (
  pages: DashboardPages,
): Promise<Record<string, number>> => {
  const counts: Record<string, number> = {};
  for (const card of STATISTICS_CARDS) {
    counts[card.label] = parseCount(
      (await pages.overall.cardValue(card.label).textContent()) ?? "",
    );
  }
  return counts;
};
export const assertKeyCardsMatchTables = async (
  pages: DashboardPages,
): Promise<void> => {
  for (const card of STATISTICS_CARDS.filter((candidate) => candidate.table)) {
    const table = pages.overall.table(card.table!.caption);
    expect(
      parseCount(await table.totalCell(card.table!.row).innerText()),
      `${card.label} card should match ${card.table!.caption} / ${card.table!.row}`,
    ).toEqual(
      parseCount(
        (await pages.overall.cardValue(card.label).innerText()).trim(),
      ),
    );
  }
};
export const assertPeopleCardsReconcile = async (
  pages: DashboardPages,
): Promise<void> => {
  const cards = await statisticsCardSnapshot(pages);
  expect(
    cards[STATISTICS_PEOPLE_CARD_RELATION.active] +
      cards[STATISTICS_PEOPLE_CARD_RELATION.stopped],
    "active plus stopped people should equal people signed up",
  ).toEqual(cards[STATISTICS_PEOPLE_CARD_RELATION.signedUp]);
};
const durationInSeconds = (value: string): number => {
  const match = value.match(/^(\d+)h\s+(\d+)m\s+(\d+)s$/);
  if (!match) throw new Error(`Unexpected duration format: "${value}"`);
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
};
export const assertP90TimeNotBelowMedian = async (
  pages: DashboardPages,
): Promise<void> => {
  const table = pages.overall.table(STATISTICS_TIME_ORDER.table);
  const p90 = (
    await table.totalCell(STATISTICS_TIME_ORDER.p90).innerText()
  ).trim();
  const median = (
    await table.totalCell(STATISTICS_TIME_ORDER.median).innerText()
  ).trim();
  const p90Unavailable = p90 === STATISTICS_NOT_AVAILABLE;
  const medianUnavailable = median === STATISTICS_NOT_AVAILABLE;
  expect(
    p90Unavailable,
    "P90 and median completion times should both be available or both be unavailable",
  ).toBe(medianUnavailable);
  if (p90Unavailable) return;
  expect(
    durationInSeconds(p90),
    "the 90th-percentile completion time should not be less than the median",
  ).toBeGreaterThanOrEqual(durationInSeconds(median));
};
export const statisticsUpdatedAt = async (
  pages: DashboardPages,
): Promise<string> =>
  (await pages.overall.lastUpdated().innerText()).replace(/\s+/g, " ").trim();

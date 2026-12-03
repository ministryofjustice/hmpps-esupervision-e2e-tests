import { expect, Page, test } from "@playwright/test";
import { DateTime } from "luxon";
import ActivityLogPage from "../../pages/mpop/activityLogPage";
import CancelledCheckinContactPage from "../../pages/mpop/cancelledCheckinContactPage";
import { displayedCheckinDatePattern } from "../../utils/date";
// Checks the contact in MPOP's activity log (MPOP shows NDelius contacts).
// NDelius updates are slow, so these checks retry.
const CONTACT_RETRY = { timeout: 90000, intervals: [3000, 5000, 10000] };
// Open check ins take longer to show as cancelled
const CANCELLED_CONTACT_RETRY = {
  timeout: 240000,
  intervals: [5000, 10000, 20000],
};
export type TaggedReason = { reason: string };
/** Reason ending in the date and time, so it is unique */
export const taggedCancelReason = (label: string): TaggedReason => ({
  reason: `${label} ${DateTime.now().toFormat("yyyy-MM-dd HH:mm:ss.SSS")}`,
});
/** Counts matches on every page for the date */
const countOnDate = async (
  activityLog: ActivityLogPage,
  crn: string,
  date: DateTime,
  countOnPage: () => Promise<number>,
): Promise<number> => {
  await activityLog.goToDate(crn, date);
  await activityLog.assertOnPage();
  const pages = await activityLog.resultsPageCount();
  let count = 0;
  for (let i = 0; i < pages; i++) {
    if (i > 0) await activityLog.goToResultsPage(crn, i);
    count += await countOnPage();
  }
  return count;
};
type FoundRow = {
  count: number;
  pageIndex: number;
  rowIndex: number;
  text: string;
};
/** Finds cancelled rows with the reason, on every page for the date */
const findCancelledRow = async (
  activityLog: ActivityLogPage,
  crn: string,
  date: DateTime,
  reason: string,
): Promise<FoundRow> => {
  await activityLog.goToDate(crn, date);
  await activityLog.assertOnPage();
  const pages = await activityLog.resultsPageCount();
  const found: FoundRow = { count: 0, pageIndex: 0, rowIndex: 0, text: "" };
  for (let i = 0; i < pages; i++) {
    if (i > 0) await activityLog.goToResultsPage(crn, i);
    const texts = await activityLog.cancelledCheckinRowTexts();
    texts.forEach((text, rowIndex) => {
      if (!text.includes(reason)) return;
      found.count += 1;
      Object.assign(found, { pageIndex: i, rowIndex, text });
    });
  }
  // Go back to the page with the match
  if (found.count > 0 && found.pageIndex !== pages - 1) {
    await activityLog.goToResultsPage(crn, found.pageIndex);
  }
  return found;
};
export const assertMpopCheckinContact = async (
  page: Page,
  crn: string,
  checkinUuid: string,
  dueDaysAhead: number,
): Promise<void> => {
  await test.step("MPOP shows the check in contact before it is cancelled", async () => {
    const activityLog = new ActivityLogPage(page);
    const dueDate = DateTime.now().plus({ days: dueDaysAhead });
    await expect(async () => {
      const count = await countOnDate(activityLog, crn, dueDate, () =>
        activityLog.checkinContactLinks(checkinUuid).count(),
      );
      expect(count, "One live contact for the check in").toBe(1);
    }).toPass(CONTACT_RETRY);
  });
};
/** The contact was updated to cancelled, not duplicated */
export const assertMpopCancelledContact = async (
  page: Page,
  crn: string,
  {
    checkinUuid,
    dueDaysAhead,
    reason,
    sensitive,
  }: {
    checkinUuid: string;
    dueDaysAhead: number;
    reason: TaggedReason;
    sensitive: boolean;
  },
): Promise<void> => {
  await test.step("MPOP shows the same contact as Online check in cancelled", async () => {
    const activityLog = new ActivityLogPage(page);
    const dueDate = DateTime.now().plus({ days: dueDaysAhead });
    // Find this test's contact by its reason
    let row: FoundRow = { count: 0, pageIndex: 0, rowIndex: 0, text: "" };
    await expect(async () => {
      row = await findCancelledRow(activityLog, crn, dueDate, reason.reason);
      expect(row.count, "One cancelled contact with this reason").toBe(1);
    }).toPass(CANCELLED_CONTACT_RETRY);
    expect(row.text).toContain("Check in status: Cancelled");
    await activityLog.openCancelledCheckin(row.rowIndex);
    const contact = new CancelledCheckinContactPage(page);
    await contact.assertOnPage();
    await expect(contact.contactType()).toContainText(/system generated/i);
    await expect(
      contact.date(),
      "The contact keeps the check in's date",
    ).toContainText(displayedCheckinDatePattern(dueDaysAhead));
    await expect(contact.sensitive()).toContainText(sensitive ? "Yes" : "No");
    const liveCount = await countOnDate(activityLog, crn, dueDate, () =>
      activityLog.checkinContactLinks(checkinUuid).count(),
    );
    expect(
      liveCount,
      "The live contact was updated, not left beside a new one",
    ).toBe(0);
  });
};

import test, { expect, Page } from "@playwright/test";
import { env } from "../../config/env";
import { getToken } from "../../api/auth";
import { getCheckin, getUpcomingCheckin } from "../../api/checkin";
import { CustomQuestion } from "../../data/models";
import OnlineCheckinJourney from "../../support/journeys/e2e/onlineCheckinJourney";
import CustomQuestionsJourney from "../../support/journeys/manage-online-checkins-ui/customQuestionsJourney";
import ManageCheckInsJourney from "../../support/journeys/manage-online-checkins-ui/manageCheckinsJourney";
import { ManageCheckinsPages } from "../../support/pages/manage-online-checkins-ui/manageCheckinsPages";
import { Pages as CheckinPages } from "../../support/pages/checkins-ui/Pages";
import {
  assertMpopCancelledContact,
  assertMpopCheckinContact,
  taggedCancelReason,
} from "../../support/assertions/mpop/cancelledCheckinContact";
import {
  openNewCheckinDueToday,
  restartAdHoc,
  restartWeekly,
} from "../../support/utils/activeCheckin";
import {
  displayedCheckinDatePattern,
  firstCheckinDateString,
} from "../../support/utils/date";
import { waitForUpcomingCheckinUuid } from "../../support/utils/waitForCheckin";
import { attachCreatedCrn } from "../../support/utils/createdCrns";

const REASON_REQUIRED = "Enter reason for cancelling";
const SENSITIVE_REQUIRED =
  "Select if the reason for cancelling includes sensitive information";
const FIRST_CHECKIN_DAYS = 7;
const NEXT_WEEK = 7;
const QUESTION: CustomQuestion = { template: "How is", text: "your health" };
// Serial: all tests share one offender, created once in beforeAll.
// Long timeout because NDelius updates can be slow.
test.describe.configure({ mode: "serial", timeout: 480000 });
let crn: string;
// New offender for this run, deleted afterwards by the CRN reporter
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  try {
    const offender = await new OnlineCheckinJourney(
      page,
    ).createOffenderAndSetupCheckins(
      firstCheckinDateString(FIRST_CHECKIN_DAYS),
    );
    crn = offender.crn;
  } finally {
    await page.close();
  }
});
test.beforeEach(async ({ browser }) => {
  await attachCreatedCrn(test.info(), crn);
});
const assertNothingBooked = async (page: Page, crn: string): Promise<void> => {
  await test.step("Nothing booked afterwards", async () => {
    const manage = await new ManageCheckInsJourney(page).openManage(crn);
    await expect(
      manage.settingsNextCheckinDate(),
      "Nothing is booked after cancelling an ad hoc check in",
    ).toHaveCount(0);
    await expect(manage.scheduleCheckInButton()).toBeVisible();
    await expect(manage.cancelCheckInLink()).toHaveCount(0);
    await new OnlineCheckinJourney(page).assertOverviewNextCheckin(
      crn,
      "No online check in scheduled",
    );
  });
};
const assertNextCheckinShown = async (
  page: Page,
  crn: string,
  daysAhead: number,
): Promise<void> => {
  await test.step("MOCI and MPOP show the next check in", async () => {
    const manage = await new ManageCheckInsJourney(page).openManage(crn);
    await expect(manage.nextCheckinDate()).toContainText(
      displayedCheckinDatePattern(daysAhead),
    );
    await expect(manage.cancelCheckInLink()).toBeVisible();
    await new OnlineCheckinJourney(page).assertOverviewNextCheckin(
      crn,
      displayedCheckinDatePattern(daysAhead),
    );
  });
};
test.describe("cancel an open ad hoc check in", () => {
  let token: string;
  let checkinUuid: string;
  test.beforeEach(async () => {
    await restartAdHoc(crn);
    token = await getToken();
    checkinUuid = await openNewCheckinDueToday(crn, token);
  });
  test("cancels an open ad hoc check in without scheduling another", async ({
    page,
  }) => {
    const journey = new ManageCheckInsJourney(page);
    const pages = new ManageCheckinsPages(page);
    await journey.login();
    await assertMpopCheckinContact(page, crn, checkinUuid, 0);
    await test.step("Blank form is refused: reason and sensitive are both required", async () => {
      await journey.openCancelCheckIn(crn);
      await pages.cancelCheckin.clickContinue();
      await expect(
        pages.cancelCheckin.fieldError(REASON_REQUIRED),
        "A reason is required to cancel",
      ).toBeVisible();
      await expect(
        pages.cancelCheckin.fieldError(SENSITIVE_REQUIRED),
      ).toBeVisible();
      expect((await getCheckin(checkinUuid, token)).status).toBe("CREATED");
    });
    await test.step("A reason alone is refused: sensitive is still required", async () => {
      await pages.cancelCheckin.enterReason("E2E reason only");
      await pages.cancelCheckin.clickContinue();
      await expect(
        pages.cancelCheckin.fieldError(SENSITIVE_REQUIRED),
      ).toBeVisible();
      await expect(pages.cancelCheckin.fieldError(REASON_REQUIRED)).toHaveCount(
        0,
      );
      expect((await getCheckin(checkinUuid, token)).status).toBe("CREATED");
    });
    const cancelReason = taggedCancelReason("E2E cancel open ad hoc");
    await journey.cancelCheckIn(crn, cancelReason.reason);
    await test.step("Success banner and check in cancelled", async () => {
      await expect(pages.manage.successBanner()).toContainText(
        "Upcoming online check in cancelled.",
      );
      const checkin = await getCheckin(checkinUuid, token);
      expect(checkin.status, "Check in should be cancelled").toBe("CANCELLED");
      expect(checkin.sensitive, "Reason was marked sensitive").toBe(true);
    });
    await assertNothingBooked(page, crn);
    await test.step("Person sees the check in has been cancelled", async () => {
      const checkinPages = new CheckinPages(page);
      await page.goto(`${env.checkInUrl()}/${checkinUuid}`);
      await expect(
        checkinPages.cancelled.mainHeading(),
        "Person should land on the cancelled page",
      ).toHaveText(checkinPages.cancelled.heading);
      await expect(checkinPages.cancelled.intro()).toBeVisible();
      await expect(checkinPages.homepage.startButton()).toHaveCount(0);
    });
    await assertMpopCancelledContact(page, crn, {
      checkinUuid,
      dueDaysAhead: 0,
      reason: cancelReason,
      sensitive: true,
    });
  });
});
test.describe("cancel a future ad hoc check in", () => {
  const DAYS_AHEAD = 3;
  test.beforeEach(async () => {
    await restartAdHoc(crn);
  });
  test("cancels a future ad hoc check in and allows rebooking", async ({
    page,
  }) => {
    const journey = new ManageCheckInsJourney(page);
    const pages = new ManageCheckinsPages(page);
    await journey.login();
    const bookCheckin = async (): Promise<string> => {
      const manage = await journey.openManage(crn);
      await manage.scheduleCheckInButton().click();
      await pages.scheduleCheckInDate.assertOnPage();
      await pages.scheduleCheckInDate.completePage(
        firstCheckinDateString(DAYS_AHEAD),
      );
      await pages.scheduleCheckInQuestions.assertOnPage();
      await pages.scheduleCheckInQuestions.clickCreate();
      await pages.manage.assertOnPage();
      await expect(pages.manage.nextCheckinDate()).toContainText(
        displayedCheckinDatePattern(DAYS_AHEAD),
      );
      return waitForUpcomingCheckinUuid(
        crn,
        await getToken(),
        DAYS_AHEAD,
        "SCHEDULED",
      );
    };
    let futureUuid = "";
    await test.step(`Book a check in ${DAYS_AHEAD} days ahead`, async () => {
      futureUuid = await bookCheckin();
    });
    await assertMpopCheckinContact(page, crn, futureUuid, DAYS_AHEAD);
    // Not sensitive, so both Yes and No get checked
    const cancelReason = taggedCancelReason("E2E cancel future ad hoc");
    await journey.cancelCheckIn(crn, cancelReason.reason, false);
    await test.step("Success banner and check in cancelled", async () => {
      await expect(pages.manage.successBanner()).toContainText(
        "Upcoming online check in cancelled.",
      );
      const checkin = await getCheckin(futureUuid, await getToken());
      expect(checkin.status).toBe("CANCELLED");
      expect(checkin.sensitive).toBe(false);
    });
    await assertMpopCancelledContact(page, crn, {
      checkinUuid: futureUuid,
      dueDaysAhead: DAYS_AHEAD,
      reason: cancelReason,
      sensitive: false,
    });
    await assertNothingBooked(page, crn);
    await test.step("The cancelled date can be rebooked", async () => {
      const rebookedUuid = await bookCheckin();
      expect(rebookedUuid).not.toBe(futureUuid);
      expect(
        (await getCheckin(futureUuid, await getToken())).status,
        "The original stays cancelled",
      ).toBe("CANCELLED");
    });
  });
});
test.describe("cancel a future weekly check in", () => {
  let token: string;
  let futureUuid: string;
  test.beforeEach(async () => {
    await restartWeekly(crn, FIRST_CHECKIN_DAYS);
    token = await getToken();
    futureUuid = await waitForUpcomingCheckinUuid(
      crn,
      token,
      FIRST_CHECKIN_DAYS,
      "SCHEDULED",
    );
  });
  test("cancels a future weekly check in and schedules the following week", async ({
    page,
  }) => {
    const journey = new ManageCheckInsJourney(page);
    const nextDays = FIRST_CHECKIN_DAYS + NEXT_WEEK;
    await journey.login();
    await assertMpopCheckinContact(page, crn, futureUuid, FIRST_CHECKIN_DAYS);
    const cancelReason = taggedCancelReason("E2E cancel future weekly");
    await journey.cancelCheckIn(crn, cancelReason.reason);
    await test.step("Success banner and check in cancelled", async () => {
      await expect(
        new ManageCheckinsPages(page).manage.successBanner(),
      ).toContainText("Upcoming online check in cancelled.");
      const cancelled = await getCheckin(futureUuid, token);
      expect(cancelled.status).toBe("CANCELLED");
      expect(cancelled.sensitive).toBe(true);
    });
    await test.step("The following week is booked", async () => {
      const nextUuid = await waitForUpcomingCheckinUuid(
        crn,
        token,
        nextDays,
        "SCHEDULED",
      );
      expect(nextUuid).not.toBe(futureUuid);
    });
    await assertNextCheckinShown(page, crn, nextDays);
    await assertMpopCancelledContact(page, crn, {
      checkinUuid: futureUuid,
      dueDaysAhead: FIRST_CHECKIN_DAYS,
      reason: cancelReason,
      sensitive: true,
    });
  });
  test("does not carry custom questions forward after cancellation", async ({
    page,
  }) => {
    const questions = new CustomQuestionsJourney(page);
    await questions.login();
    await questions.assignCustomQuestions(crn, [QUESTION]);
    await test.step("The question is on the check in before it is cancelled", async () => {
      const upcoming = await getUpcomingCheckin(crn, token);
      expect(upcoming.checkinUuid).toBe(futureUuid);
      expect(upcoming.questions.join("\n")).toContain(QUESTION.text);
    });
    await new ManageCheckInsJourney(page).cancelCheckIn(
      crn,
      "E2E cancel with custom questions",
    );
    await test.step("The replacement, a week later, has no custom questions", async () => {
      expect((await getCheckin(futureUuid, token)).status).toBe("CANCELLED");
      const replacementUuid = await waitForUpcomingCheckinUuid(
        crn,
        token,
        FIRST_CHECKIN_DAYS + NEXT_WEEK,
        "SCHEDULED",
      );
      const upcoming = await getUpcomingCheckin(crn, token);
      expect(upcoming.checkinUuid).toBe(replacementUuid);
      expect(upcoming.questions.join("\n")).not.toContain(QUESTION.text);
    });
    await questions.assertNoCustomQuestions(crn);
  });
});
test.describe("cancel an open weekly check in", () => {
  let token: string;
  let openUuid: string;
  test.beforeEach(async () => {
    // First check in today opens it straight away
    await restartWeekly(crn, 0);
    token = await getToken();
    openUuid = await waitForUpcomingCheckinUuid(crn, token, 0, "CREATED");
  });
  test("cancels an open weekly check in and schedules the next check in", async ({
    page,
  }) => {
    const journey = new ManageCheckInsJourney(page);
    await journey.login();
    await assertMpopCheckinContact(page, crn, openUuid, 0);
    const cancelReason = taggedCancelReason("E2E cancel open weekly");
    await journey.cancelCheckIn(crn, cancelReason.reason);
    await test.step("Success banner and check in cancelled", async () => {
      await expect(
        new ManageCheckinsPages(page).manage.successBanner(),
      ).toContainText("Upcoming online check in cancelled.");
      const cancelled = await getCheckin(openUuid, token);
      expect(cancelled.status).toBe("CANCELLED");
      expect(cancelled.sensitive).toBe(true);
    });
    await test.step("Next week is booked", async () => {
      await waitForUpcomingCheckinUuid(crn, token, NEXT_WEEK, "SCHEDULED");
    });
    await assertNextCheckinShown(page, crn, NEXT_WEEK);
    await test.step("The person's link shows the cancelled page", async () => {
      const checkinPages = new CheckinPages(page);
      await page.goto(`${env.checkInUrl()}/${openUuid}`);
      await expect(checkinPages.cancelled.mainHeading()).toHaveText(
        checkinPages.cancelled.heading,
      );
      await expect(checkinPages.homepage.startButton()).toHaveCount(0);
    });
    await assertMpopCancelledContact(page, crn, {
      checkinUuid: openUuid,
      dueDaysAhead: 0,
      reason: cancelReason,
      sensitive: true,
    });
  });
});

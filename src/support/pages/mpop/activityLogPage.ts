import { Locator, Page } from "@playwright/test";
import { DateTime } from "luxon";
import PractitionerBasePage from "../base/practitionerBasePage";

import { env } from "../../../config/env";
const ACTIVITY_LOG_PAGE_SIZE = 25;
export default class ActivityLogPage extends PractitionerBasePage {
  constructor(page: Page) {
    super(page, "Contacts");
  }
  manageCheckinLink(checkinUuid?: string): Locator {
    if (checkinUuid) {
      return this.checkinContactLinks(checkinUuid).first();
    }
    return this.getQA("esup-manage-link").first();
  }

  /** All live contacts for the check in */
  checkinContactLinks(checkinUuid: string): Locator {
    return this.getQA("esup-manage-link").locator(
      `xpath=self::a[contains(substring-before(concat(@href, '?'), '?'), '/appointments/${checkinUuid}/check-in/update')]`,
    );
  }
  async openCheckinReview(checkinUuid?: string): Promise<void> {
    await this.manageCheckinLink(checkinUuid).click();
  }
  /** Activity log filtered to one date */
  async goToDate(crn: string, date: DateTime): Promise<void> {
    const day = date.toFormat("d/M/yyyy");
    const query = new URLSearchParams({
      dateFrom: day,
      dateTo: day,
      submit: "true",
    });
    await this.page.goto(`${env.mpopUrl()}/case/${crn}/activity-log?${query}`);
  }
  /** Another page of the same filter */
  async goToResultsPage(crn: string, pageIndex: number): Promise<void> {
    await this.page.goto(
      `${env.mpopUrl()}/case/${crn}/activity-log?page=${pageIndex}`,
    );
  }
  async resultsPageCount(): Promise<number> {
    const total = this.getQA("results-count-total");
    if ((await total.count()) === 0) return 1;
    const results = Number(await total.innerText());
    return Math.max(1, Math.ceil(results / ACTIVITY_LOG_PAGE_SIZE));
  }
  cancelledCheckinLinks(): Locator {
    return this.getQA("view-link").filter({
      hasText: "Online check in cancelled",
    });
  }
  cancelledCheckinRows(): Locator {
    return this.page
      .locator("tr")
      .filter({ has: this.cancelledCheckinLinks() });
  }
  /** Text of each cancelled row, including collapsed notes */
  async cancelledCheckinRowTexts(): Promise<string[]> {
    return this.cancelledCheckinRows().evaluateAll((rows: Element[]) =>
      rows.map((row) => (row.textContent ?? "").replace(/\s+/g, " ")),
    );
  }
  async openCancelledCheckin(rowIndex: number): Promise<void> {
    await this.cancelledCheckinRows()
      .nth(rowIndex)
      .locator(this.cancelledCheckinLinks())
      .click();
  }
}

import { Page } from "@playwright/test";
import PractitionerBasePage from "../base/practitionerBasePage";

export default class CancelCheckinPage extends PractitionerBasePage {
  constructor(page: Page) {
    super(page, "Cancel upcoming online check in for");
  }
  async enterReason(reason: string): Promise<void> {
    await this.fillText("cancel-checkin-reason", reason);
  }
  async completePage(reason: string, sensitive = true): Promise<void> {
    await this.enterReason(reason);
    await this.clickRadioByName(
      "cancel-checkin-sensitive",
      sensitive
        ? "Yes, it includes sensitive information"
        : "No, it is not sensitive",
    );
    await this.clickContinue();
  }
}

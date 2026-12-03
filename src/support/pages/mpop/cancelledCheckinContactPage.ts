import { Locator, Page } from "@playwright/test";
import PractitionerBasePage from "../base/practitionerBasePage";
export default class CancelledCheckinContactPage extends PractitionerBasePage {
  constructor(page: Page) {
    super(page, "Online check in cancelled");
  }
  contactType(): Locator {
    return this.getQA("appointmentType");
  }
  date(): Locator {
    return this.getQA("dateValue");
  }
  sensitive(): Locator {
    return this.getSummaryValue("Sensitive");
  }
}

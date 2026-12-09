import { Locator, Page } from "@playwright/test";

export default class CaseBanner {
  constructor(private readonly page: Page) {}

  details(): Locator {
    return this.page.locator(".pop-header__details");
  }

  fields(): Locator {
    return this.details().locator("h1, li");
  }

  crn(): Locator {
    return this.page.locator('[data-qa="crn"]');
  }

  dob(): Locator {
    return this.page.locator('.person-header [data-qa="dob"]');
  }

  photo(): Locator {
    return this.page.locator(".person-header img").first();
  }

  tierLink(): Locator {
    return this.page
      .locator(".person-header")
      .getByRole("link", { name: /tier/i });
  }
}

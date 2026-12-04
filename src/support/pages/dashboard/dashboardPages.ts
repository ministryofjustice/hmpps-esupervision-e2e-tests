import { type Page } from "@playwright/test";
import Footer from "./footer";
import Header from "./header";
import OverallPage from "./overallPage";
import PhaseBanner from "./phaseBanner";

export class DashboardPages {
  readonly overall: OverallPage;
  readonly header: Header;
  readonly phaseBanner: PhaseBanner;
  readonly footer: Footer;

  constructor(page: Page) {
    this.overall = new OverallPage(page);
    this.header = new Header(page);
    this.phaseBanner = new PhaseBanner(page);
    this.footer = new Footer(page);
  }
}

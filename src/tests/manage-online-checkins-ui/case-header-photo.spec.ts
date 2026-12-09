import { Page } from "@playwright/test";
import { env } from "../../config/env";
import { assertActiveManageCrn } from "../../support/assertions/api/supervisionPackageAPI";
import CaseBanner from "../../support/pages/manage-online-checkins-ui/caseBanner";
import { ManageCheckinsPages } from "../../support/pages/manage-online-checkins-ui/manageCheckinsPages";
import { expect, test } from "../../support/utils/dashboard/dashboardTest";
import ManageCheckInsJourney from "../../support/journeys/manage-online-checkins-ui/manageCheckinsJourney";
import { getToken } from "../../api/auth";
import { getOffenderByCrn } from "../../api/offender";

// The  header photo is checked here, not in assertCaseBanner, because setup pages
// show a the header before a photo is uploaded. TEST_ADHOC_CRN is set up
// (VERIFIED), so it always has a setup photo, and no other test changes it.
const crn = env.adhocCrn();

// The photo URL is signed: its query string changes on every request, but the
// part before "?" identifies the stored photo, so only that part is compared.
const withoutQuery = (url: string, base: string): string => {
  const parsed = new URL(url, base);
  return `${parsed.origin}${parsed.pathname}`;
};

let setupPhoto = "";

test.beforeAll(async () => {
  await assertActiveManageCrn(crn);
  const { photoUrl } = await getOffenderByCrn(crn, await getToken());
  expect(photoUrl, `${crn} should have a setup photo in the API`).toBeTruthy();
  setupPhoto = withoutQuery(photoUrl as string, env.esupervisionApiUrl());
});

// Checks the header shows this CRN's setup photo - not a placeholder or another
// person's photo - and that the image actually loaded rather than broke.
const assertSetupPhotoShown = async (
  page: Page,
  where: string,
): Promise<void> => {
  const photo = new CaseBanner(page).photo();
  await expect(photo, `${where} header should show a photo`).toBeVisible();

  const src = await photo.getAttribute("src");
  expect(src, `${where} header photo should have a src`).toBeTruthy();
  expect(
    withoutQuery(src as string, page.url()),
    `${where} header should show ${crn}'s setup photo from the API`,
  ).toBe(setupPhoto);

  await expect
    .poll(
      () =>
        photo.evaluate(
          (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
        ),
      { message: `${where} header photo should load, not show a broken image` },
    )
    .toBe(true);
};

// MOCI pages get the person header from two layouts this test can reach with a
// stable CRN: contacts.njk (manage page) and _form.njk (change frequency page).
test("case header shows the setup photo across MOCI layouts", async ({
  page,
}) => {
  const journey = new ManageCheckInsJourney(page);
  const pages = new ManageCheckinsPages(page);
  await journey.login();

  await test.step("MOCI manage page (contacts layout)", async () => {
    await journey.openManage(crn);
    await assertSetupPhotoShown(page, "MOCI manage page");
  });

  await test.step("MOCI change frequency page (form layout)", async () => {
    // Opened only - never submitted, so the CRN is left unchanged.
    await pages.manage.clickChangeFrequency();
    await pages.checkinFrequency.assertOnPage();
    await assertSetupPhotoShown(page, "MOCI change frequency page");
  });
});

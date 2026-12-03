import { expect } from "@playwright/test";
import {
  getCheckin,
  getUpcomingCheckin,
  listOffenderCheckins,
} from "../../api/checkin";
import { getOffenderByCrn } from "../../api/offender";
import { env } from "../../config/env";
import { DateTime } from "luxon";
import { isoDateString, today } from "./date";
export const waitForAwaitingCheckinUuid = async (
  crn: string,
  token: string,
): Promise<string> => {
  let checkinUuid = "";

  await expect
    .poll(
      async () => {
        const offender = await getOffenderByCrn(crn, token);
        if (!offender) return "";

        const checkin = await listOffenderCheckins(
          env.practitionerName(),
          offender.uuid,
          token,
          "AWAITING_CHECKIN",
        );
        checkinUuid = checkin[0]?.uuid ?? "";
        return checkinUuid;
      },
      {
        message: `No AWAITING_CHECKIN check in was created for ${crn}`,
        timeout: 60000,
        intervals: [2000, 5000, 10000],
      },
    )
    .not.toBe("");
  return checkinUuid;
};
/** Waits for the upcoming check in on that date with that status */
export const waitForUpcomingCheckinUuid = async (
  crn: string,
  token: string,
  daysAhead: number,
  status: "SCHEDULED" | "CREATED",
): Promise<string> => {
  const dueDate = isoDateString(DateTime.now().plus({ days: daysAhead }));
  let checkinUuid = "";
  await expect
    .poll(
      async () => {
        const upcoming = await getUpcomingCheckin(crn, token);
        if (upcoming.expectedCheckinDate !== dueDate || !upcoming.checkinUuid) {
          return "";
        }
        const checkin = await getCheckin(upcoming.checkinUuid, token);
        checkinUuid = checkin.status === status ? checkin.uuid : "";
        return checkinUuid;
      },
      {
        message: `No ${status} check in due ${dueDate} for ${crn}`,
        timeout: 15000,
        intervals: [1000, 2000, 5000],
      },
    )
    .not.toBe("");
  return checkinUuid;
};

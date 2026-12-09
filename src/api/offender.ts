import { env } from "../config/env";
import { isoDateString, today } from "../support/utils/date";
import { assertOk, authHeader, withApiContext } from "./apiHelper";

export interface Offender {
  uuid: string;
  status: string;
  currentEvent?: number | null;
  photoUrl?: string | null;
}

export const findOffenderByCrn = async (
  crn: string,
  token: string,
): Promise<Offender | null> =>
  withApiContext<Offender | null>(async (ctx) => {
    const response = await ctx.get(`/v2/offenders/crn/${crn}`, {
      headers: authHeader(token),
    });
    if (response.status() === 404) {
      return null;
    }
    await assertOk(response, `Get offender ${crn}`);
    return (await response.json()) as Offender;
  });

export const getOffenderByCrn = async (
  crn: string,
  token: string,
): Promise<Offender> => {
  const offender = await findOffenderByCrn(crn, token);
  if (!offender) {
    throw new Error(`Get offender ${crn} failed: 404 not registered`);
  }
  return offender;
};

export interface OffenderHeader {
  tierScore: string | null;
  tierProvisional?: boolean | null;
}

export const getOffenderHeader = async (
  crn: string,
  token: string,
): Promise<OffenderHeader> =>
  withApiContext<OffenderHeader>(async (ctx) => {
    const response = await ctx.get(`/v2/offenders/header/${crn}`, {
      headers: authHeader(token),
    });
    await assertOk(response, `Get offender header ${crn}`);
    return (await response.json()) as OffenderHeader;
  });

export interface SupervisionPackageStatus {
  onSupervisionPackage: boolean;
  inFinalThird: boolean;
  inEarlyEngagement: boolean;
  /** Custody status Recalled (C) on any sentence, and not unlawfully at large. */
  recalled: boolean;
}

export const findSupervisionPackageStatus = async (
  crn: string,
  token: string,
): Promise<SupervisionPackageStatus | null> =>
  withApiContext<SupervisionPackageStatus | null>(async (ctx) => {
    const response = await ctx.get(
      `/v2/offenders/crn/${crn}/supervision-package`,
      { headers: authHeader(token) },
    );
    if (response.status() === 404) {
      return null;
    }
    await assertOk(response, `Get supervision package for ${crn}`);
    return (await response.json()) as SupervisionPackageStatus;
  });

export interface CheckinScheduleOpts {
  /** SCHEDULED by default; AD_HOC has nothing booked */
  mode?: "SCHEDULED" | "AD_HOC";
  firstCheckin?: string;
  checkinInterval?: string;
  contactPreference?: "PHONE" | "EMAIL";
  /** Restart now runs the eligibility check, which needs these answers */
  eligibilityAnswers?: {
    accreditedProgramme: boolean;
    deviceRestriction: boolean;
    youthSentence: boolean;
  };
}

export const reactivateOffender = async (
  offenderUuid: string,
  token: string,
  opts: CheckinScheduleOpts = {},
): Promise<void> =>
  withApiContext(async (ctx) => {
    const requestedBy = env.practitionerName();
    const response = await ctx.post(
      `/v2/offenders/${offenderUuid}/reactivate`,
      {
        headers: authHeader(token),
        data: {
          requestedBy,
          reason: "E2E test",
          checkinSchedule:
            opts.mode === "AD_HOC"
              ? { requestedBy, mode: "AD_HOC" }
              : {
                  requestedBy,
                  firstCheckin: opts.firstCheckin ?? isoDateString(today),
                  checkinInterval: opts.checkinInterval ?? "WEEKLY",
                  // restore weekly check ins for the next run, even if a test left this CRN on ad hoc
                  mode: "SCHEDULED",
                },
          // Default: no programme, no device restriction, no youth sentence
          eligibilityAnswers: opts.eligibilityAnswers ?? {
            accreditedProgramme: false,
            deviceRestriction: false,
            youthSentence: false,
          },
          ...(opts.contactPreference
            ? {
                contactPreference: {
                  requestedBy,
                  contactPreference: opts.contactPreference,
                },
              }
            : {}),
        },
      },
    );
    await assertOk(response, `Reactivate offender ${offenderUuid}`);
  });

export const deactivateOffender = async (
  offenderUuid: string,
  token: string,
  reason = "E2E Cleanup",
): Promise<void> =>
  withApiContext(async (ctx) => {
    const response = await ctx.post(
      `/v2/offenders/${offenderUuid}/deactivate`,
      {
        headers: authHeader(token),
        data: {
          requestedBy: env.practitionerName(),
          reason,
          sensitive: false,
        },
      },
    );
    await assertOk(response, `Deactivate offender ${offenderUuid}`);
  });

/** DEV only- tests not configured to run in any other environment. Deletes the person and all their data from the API
 * The API refuses until the case has been deleted in NDelius, so call this after that
 * Returns false for a 404: there was nothing to delete
 */
export const deleteOffenderRecord = async (
  crn: string,
  token: string,
): Promise<boolean> =>
  withApiContext(async (ctx) => {
    const response = await ctx.delete(`/v2/test-support/offenders/crn/${crn}`, {
      headers: authHeader(token),
    });
    if (response.status() === 404) {
      return false;
    }
    await assertOk(response, `Delete offender record for ${crn}`);
    return true;
  });

export interface PilotCase {
  crn: string;
  inPilot: boolean;
  /** The value before this change */
  previousInPilot: boolean;
  practitionerId: string;
  status: string;
}

/**
 * DEV only. Marks a person as a pilot case (in online check ins before 1 October 2026), or not.
 * Returns null for a 404: the endpoint isn't deployed, or the API doesn't know the CRN.
 */
export const setPilotCase = async (
  crn: string,
  inPilot: boolean,
  token: string,
): Promise<PilotCase | null> =>
  withApiContext(async (ctx) => {
    const response = await ctx.put(
      `/v2/test-support/offenders/crn/${crn}/pilot`,
      { headers: authHeader(token), data: { inPilot } },
    );
    if (response.status() === 404) {
      return null;
    }
    await assertOk(response, `Set pilot case for ${crn}`);
    return (await response.json()) as PilotCase;
  });

export interface ActiveSentence {
  eventNumber: number;
  description: string;
  expectedEndDate: string | null;
}

interface PersonalDetailsResponse {
  events?: {
    number: number;
    sentence: { description: string; expectedEndDate?: string | null } | null;
  }[];
}

export const getActiveSentences = async (
  crn: string,
  token: string,
): Promise<ActiveSentence[]> =>
  withApiContext(async (ctx) => {
    const response = await ctx.get(
      `/v2/offenders/crn/${crn}/personal-details`,
      { headers: authHeader(token) },
    );
    await assertOk(response, `Get personal details ${crn}`);
    const body = (await response.json()) as PersonalDetailsResponse;
    return (body.events ?? [])
      .flatMap(({ number, sentence }) =>
        sentence
          ? [
              {
                eventNumber: number,
                description: sentence.description,
                expectedEndDate: sentence.expectedEndDate ?? null,
              },
            ]
          : [],
      )
      .sort((a, b) =>
        (b.expectedEndDate ?? "").localeCompare(a.expectedEndDate ?? ""),
      );
  });

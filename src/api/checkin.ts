import { env } from "../config/env";
import { assertOk, authHeader, withApiContext } from "./apiHelper";

export const createEsupervisionCheckin = async (
  crn: string,
  dueDate: string,
  token: string,
): Promise<string> =>
  withApiContext<string>(async (ctx) => {
    const response = await ctx.post(`/v2/offender_checkins/crn`, {
      headers: authHeader(token),
      data: { practitioner: env.practitionerName(), offender: crn, dueDate },
    });
    await assertOk(response, `Create checkin for ${crn}`);
    return (await response.json()).uuid;
  });

export const cancelCheckin = async (
  uuid: string,
  reason: string,
  token: string,
): Promise<void> =>
  withApiContext<void>(async (ctx) => {
    const response = await ctx.post(`/v2/offender_checkins/${uuid}/cancel`, {
      headers: authHeader(token),
      data: { cancelledBy: env.practitionerName(), reason },
    });
    await assertOk(response, `Cancel checkin ${uuid}`);
  });

export interface CheckinSummary {
  uuid: string;
  crn: string;
  status: string;
  dueDate: string;
  createdBy: string;
}

export interface Checkin extends CheckinSummary {
  reviewedAt: string | null;
  sensitive: boolean;
}

export const getCheckin = async (
  uuid: string,
  token: string,
): Promise<Checkin> =>
  withApiContext<Checkin>(async (ctx) => {
    const response = await ctx.get(`/v2/offender_checkins/${uuid}`, {
      headers: authHeader(token),
    });
    await assertOk(response, `Get checkin ${uuid}`);
    return (await response.json()) as Checkin;
  });

export type CheckinUseCase =
  "AWAITING_CHECKIN" | "NEEDS_ATTENTION" | "REVIEWED";

export const listOffenderCheckins = async (
  practitioner: string,
  offenderUuid: string,
  token: string,
  useCase?: CheckinUseCase,
): Promise<CheckinSummary[]> =>
  withApiContext<CheckinSummary[]>(async (ctx) => {
    const response = await ctx.get(`/v2/offender_checkins`, {
      headers: authHeader(token),
      params: {
        practitioner,
        offenderId: offenderUuid,
        direction: "DESC",
        ...(useCase ? { useCase } : {}),
      },
    });
    await assertOk(response, `List checkins for offender ${offenderUuid}`);
    const body = (await response.json()) as { content?: CheckinSummary[] };
    return body.content ?? [];
  });

// Removes every question assigned to a CRN's upcoming check in. Used both as
// teardown and as a precondition, because the Add question button disappears at
// MAX_CUSTOM_QUESTIONS.
export const deleteAssignedQuestions = async (
  crn: string,
  token: string,
): Promise<void> =>
  withApiContext(async (ctx) => {
    const response = await ctx.delete(`/v2/questions/assignment`, {
      headers: authHeader(token),
      params: { crn },
    });
    await assertOk(response, `Delete assigned questions for ${crn}`);
  });
export interface UpcomingCheckin {
  expectedCheckinDate: string | null;
  /** SCHEDULED or CREATED check in for that date, once it exists */
  checkinUuid: string | null;
  questions: string[];
}
export const getUpcomingCheckin = async (
  crn: string,
  token: string,
): Promise<UpcomingCheckin> =>
  withApiContext<UpcomingCheckin>(async (ctx) => {
    const response = await ctx.get(
      `/v2/questions/upcoming/${crn}/offender-questions`,
      { headers: authHeader(token), params: { language: "en-GB" } },
    );
    await assertOk(response, `Get upcoming check in for ${crn}`);
    const body = await response.json();
    return {
      expectedCheckinDate: body.expectedCheckinDate ?? null,
      checkinUuid: body.checkinUuid ?? null,
      questions: (body.questions ?? []).map(
        (q: { question: string }) => q.question,
      ),
    };
  });

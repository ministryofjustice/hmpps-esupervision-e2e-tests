import { asYearMonth } from "../../support/utils/dashboard/yearMonth";
import { STATISTICS_FILTERS } from "./statisticsDashboard";

export const EARLIEST_MONTH = asYearMonth(STATISTICS_FILTERS.defaultFrom);

export const QUERY_MONTH_FROM = STATISTICS_FILTERS.monthFromQueryParam;
export const QUERY_MONTH_TO = STATISTICS_FILTERS.monthToQueryParam;
export const SELECT_MONTH_FROM_ID = STATISTICS_FILTERS.monthFromId;
export const SELECT_MONTH_TO_ID = STATISTICS_FILTERS.monthToId;

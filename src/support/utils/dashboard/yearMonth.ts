import { DateTime } from "luxon";

declare const yearMonth: unique symbol;

export type YearMonth = string & { readonly [yearMonth]: "YearMonth" };

const YEAR_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export const asYearMonth = (value: string): YearMonth => {
  if (!YEAR_MONTH.test(value)) {
    throw new Error(`Expected a YYYY-MM month but got "${value}"`);
  }
  return value as YearMonth;
};

const ZONE = "Europe/London";

const toMonthValue = (date: DateTime): YearMonth =>
  asYearMonth(date.setZone(ZONE).toFormat("yyyy-MM"));

export const currentMonth = (): YearMonth => toMonthValue(DateTime.now());

export const lastCompleteMonths = (count: number): YearMonth[] => {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error(`Month count must be a positive integer, got ${count}`);
  }

  const lastCompleteMonth = DateTime.now()
    .setZone(ZONE)
    .startOf("month")
    .minus({ months: 1 });
  return Array.from({ length: count }, (_, index) =>
    toMonthValue(lastCompleteMonth.minus({ months: count - index - 1 })),
  );
};

export const yearMonthsBetween = (
  from: YearMonth,
  to: YearMonth,
): YearMonth[] => {
  let month = DateTime.fromFormat(from, "yyyy-MM", { zone: ZONE }).startOf(
    "month",
  );
  const last = DateTime.fromFormat(to, "yyyy-MM", { zone: ZONE }).startOf(
    "month",
  );
  const months: YearMonth[] = [];

  while (month <= last) {
    months.push(asYearMonth(month.toFormat("yyyy-MM")));
    month = month.plus({ months: 1 });
  }

  return months;
};

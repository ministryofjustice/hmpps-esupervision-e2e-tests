export const STATISTICS_NOT_AVAILABLE = "Not available";
export const STATISTICS_PAGE = {
  heading: "Check in with your probation officer data dashboard",
  updatedAtPrefix: "This data was last updated on",
  updatedAtFormat:
    /This data was last updated on \d{2}\/\d{2}\/\d{4} at \d{1,2}:\d{2}:\d{2}/,
  keyDataHeading: "Key data at a glance",
  themesHeading: "View data by theme",
} as const;
export const STATISTICS_FORMATS = {
  count: /^\s*(?:\d+|\d{1,3}(?:,\d{3})+)\s*$/,
  // Known issue: active users can be negative (people signed up minus people
  // stopped in the period). Allowed only for that figure until the separate
  // ticket fixes it - then switch those back to "count".
  countMayBeNegative: /^\s*-?(?:\d+|\d{1,3}(?:,\d{3})+)\s*$/,
  percentageMayBeNegative: /^\s*-?(?:\d+|\d{1,3}(?:,\d{3})+)\.\d{2}%\s*$/,
  average: /^\s*(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?\s*$/,
  duration: /^\s*\d+h\s+\d+m\s+\d+s\s*$/,
  percentage: /^\s*(?:\d+|\d{1,3}(?:,\d{3})+)\.\d{2}%\s*$/,
} as const;
export const STATISTICS_DURATION_OR_NOT_AVAILABLE = new RegExp(
  `(?:${STATISTICS_FORMATS.duration.source})|(?:^\\s*${STATISTICS_NOT_AVAILABLE}\\s*$)`,
);
export type StatisticsValueFormat =
  "count" | "countMayBeNegative" | "average" | "duration" | "notAvailable";
export type StatisticsPercentageFormat =
  "percentage" | "percentageMayBeNegative" | "blank" | "notAvailable";
export interface StatisticsRow {
  label: string;
  valueFormat: StatisticsValueFormat;
  percentageFormat: StatisticsPercentageFormat;
}
export interface StatisticsTable {
  caption: string;
  valueHeading: "Total" | "Time";
  percentageHeading: string;
  percentageDenominatorRows?: string[];
  percentageDenominatorTable?: {
    caption: string;
    row: string;
    minusRow?: string;
  };
  rows: StatisticsRow[];
}
export interface StatisticsTab {
  id: string;
  visibleLabel: string;
  accessibleLabel: string;
  heading: string;
  position: number;
  tables: StatisticsTable[];
}
const count = (
  label: string,
  percentageFormat: StatisticsPercentageFormat = "blank",
): StatisticsRow => ({ label, valueFormat: "count", percentageFormat });
const duration = (label: string): StatisticsRow => ({
  label,
  valueFormat: "duration",
  percentageFormat: "blank",
});
const unavailable = (label: string, percentage = false): StatisticsRow => ({
  label,
  valueFormat: "notAvailable",
  percentageFormat: percentage ? "notAvailable" : "blank",
});
const table = (
  caption: string,
  rows: StatisticsRow[],
  percentageHeading = "",
  valueHeading: StatisticsTable["valueHeading"] = "Total",
  percentageDenominatorRows?: string[],
  percentageDenominatorTable?: StatisticsTable["percentageDenominatorTable"],
): StatisticsTable => ({
  caption,
  rows,
  percentageHeading,
  valueHeading,
  percentageDenominatorRows,
  percentageDenominatorTable,
});
export interface StatisticsCard {
  label: string;
  valueFormat: "count" | "countMayBeNegative";
  table?: {
    caption: string;
    row: string;
  };
}
export const STATISTICS_CARDS: StatisticsCard[] = [
  {
    label: "check ins completed",
    valueFormat: "count",
    table: {
      caption: "Number of check ins completed and missed",
      row: "Number of check ins completed",
    },
  },
  {
    label: "check ins missed",
    valueFormat: "count",
    table: {
      caption: "Number of check ins completed and missed",
      row: "Number of check ins missed",
    },
  },
  {
    label: "people signed up to the service",
    valueFormat: "count",
    table: {
      caption: "People signed up and using the service",
      row: "Number of people signed up to the service",
    },
  },
  {
    label: "people actively using the service",
    valueFormat: "countMayBeNegative", // known issue, see STATISTICS_FORMATS
    table: {
      caption: "People signed up and using the service",
      row: "Number of people actively using the service",
    },
  },
  {
    label: "people who have stopped using the service",
    valueFormat: "count",
  },
];
export const STATISTICS_MONTHLY_SUM_CARD_LABELS = [
  "check ins completed",
  "check ins missed",
] as const;
export const STATISTICS_PEOPLE_CARD_RELATION = {
  active: "people actively using the service",
  stopped: "people who have stopped using the service",
  signedUp: "people signed up to the service",
} as const;
export const STATISTICS_TIME_ORDER = {
  table: "How long it takes people to complete check ins",
  p90: "Time it takes 90% of check ins to be completed",
  median: "Median time to complete check ins",
} as const;
export const STATISTICS_FILTERS = {
  detailsSummary: "Filter data",
  monthFromId: "monthFrom",
  monthToId: "monthTo",
  regionId: "region",
  monthFromQueryParam: "monthFrom",
  monthToQueryParam: "monthTo",
  regionQueryParam: "region",
  fromLabel: "From",
  toLabel: "To",
  regionLabel: "Select region",
  allRegions: "All regions",
  apply: "Apply filters",
  reset: "Reset filters",
  feedbackUnavailableByRegion:
    "Feedback is not yet available by region. Select all regions to see feedback.",
  defaultFrom: "2025-08",
  rangeError: "The 'From' month must be before the 'To' month",
  unknownRegion: "ZZZZZZZZZZZZZZZZZZZZ",
} as const;
export const STATISTICS_TABS: StatisticsTab[] = [
  {
    id: "how-the-service-is-used",
    visibleLabel: "How the service is used",
    accessibleLabel: "How the service is used",
    heading: "How the service is used",
    position: 1,
    tables: [
      // Active users as a percentage of people signed up
      table(
        "People signed up and using the service",
        [
          count("Number of people signed up to the service"),
          {
            // Known issue: can be negative, see STATISTICS_FORMATS
            label: "Number of people actively using the service",
            valueFormat: "countMayBeNegative",
            percentageFormat: "percentageMayBeNegative",
          },
        ],
        "Percentage of people",
        "Total",
        ["Number of people signed up to the service"],
      ),
      table(
        "Number of check ins completed and missed",
        [
          count("Number of check ins completed", "percentage"),
          count("Number of check ins missed", "percentage"),
        ],
        "Percentage of delivered check ins",
        "Total",
        ["Number of check ins completed", "Number of check ins missed"],
      ),
      table(
        "Stopping, restarting and cancelling check ins",
        [
          unavailable("Number of check ins cancelled by the practitioner"),
          unavailable(
            "Number of people who have been automatically stopped",
            true,
          ),
          unavailable(
            "Number of people who have been stopped by their practitioner",
            true,
          ),
          unavailable(
            "Number of people who have been restarted by their practitioner",
            true,
          ),
        ],
        "Percentage of people",
      ),
      table(
        "Recurring vs one at a time check ins scheduled",
        [
          unavailable(
            "Number of people actively using the service scheduled for recurring check ins",
            true,
          ),
          unavailable(
            "Number of people actively using the service scheduled for ad-hoc check ins",
            true,
          ),
        ],
        "Percentage of people",
      ),
    ],
  },
  {
    id: "managing-risk",
    visibleLabel: "Managing risk",
    accessibleLabel: "Managing risk",
    heading: "Managing risk",
    position: 2,
    tables: [
      table(
        "Did the check in help the practitioner with risk management",
        [
          unavailable("Yes", true),
          unavailable("No", true),
          unavailable("Not answered", true),
          unavailable("Data missing", true),
        ],
        "Percentage of all check ins",
      ),
      table(
        "Check ins needing attention",
        [
          unavailable(
            "Number of check ins with items that need attention",
            true,
          ),
          unavailable(
            "Average number of items that need attention per check in",
          ),
          unavailable(
            "Check ins where ID check was failed by the system",
            true,
          ),
          unavailable(
            "Check ins where liveness check was failed by the system",
            true,
          ),
        ],
        "Percentage of completed check ins",
      ),
      table(
        "Identity review",
        [
          unavailable(
            "Check ins where practitioner and system review of photo were different",
            true,
          ),
          unavailable(
            "Check ins where practitioner has identified something concerning in the check in image",
            true,
          ),
          unavailable(
            "Check ins where practitioner has identified the person is not who is expected",
            true,
          ),
        ],
        "Percentage of completed check ins",
      ),
    ],
  },
  {
    id: "scheduling",
    visibleLabel: "Scheduling",
    accessibleLabel: "Scheduling check ins",
    heading: "Scheduling check ins",
    position: 3,
    tables: [
      table(
        "Frequency of check ins",
        [
          unavailable("Number of people scheduled to check in weekly", true),
          unavailable(
            "Number of people scheduled to check in every 2 weeks",
            true,
          ),
          unavailable(
            "Number of people scheduled to check in every 4 weeks",
            true,
          ),
          unavailable(
            "Number of people scheduled to check in every 8 weeks",
            true,
          ),
        ],
        "Percentage of people signed up",
      ),
      table(
        "Recurring vs one at a time check ins scheduled",
        [
          unavailable(
            "Number of people actively using the service scheduled for recurring check ins",
            true,
          ),
          unavailable(
            "Number of people actively using the service scheduled for ad-hoc check ins",
            true,
          ),
        ],
        "Percentage of people",
      ),
    ],
  },
  {
    id: "link-status",
    visibleLabel: "Link status",
    accessibleLabel: "Link status",
    heading: "Link status",
    position: 4,
    tables: [
      table(
        "Check in link delivery status",
        [
          unavailable("Number of check in links sent"),
          unavailable("Successfully delivered", true),
          unavailable("Failed to deliver (will not retry)", true),
          unavailable("Failed to deliver (could retry)", true),
          unavailable("Sending in progress", true),
        ],
        "Percentage of all check ins",
      ),
    ],
  },
  {
    id: "additional-questions",
    visibleLabel: "Questions",
    accessibleLabel: "Additional Questions",
    heading: "Additional questions and how they’re used",
    position: 5,
    tables: [
      table(
        "Check ins with additional questions",
        [
          unavailable(
            "Number of check ins that include additional questions",
            true,
          ),
          unavailable(
            "Number of check ins that don’t include additional questions",
            true,
          ),
          unavailable("Number of check ins with 1 additional question", true),
          unavailable("Number of check ins with 2 additional questions", true),
          unavailable("Number of check ins with 3 additional questions", true),
        ],
        "Percentage of check ins",
      ),
      table(
        "Type of additional questions added",
        [
          unavailable(
            "Number of check ins that include only write your own questions",
            true,
          ),
          unavailable(
            "Number of check ins that include write your own and fill in the blank questions",
            true,
          ),
          unavailable(
            "Number of check ins that include only fill in the blank questions",
            true,
          ),
        ],
        "Percentage of check ins",
      ),
    ],
  },
  {
    id: "device-use",
    visibleLabel: "Device use",
    accessibleLabel: "Device use",
    heading: "Device use",
    position: 6,
    tables: [
      table(
        "What devices people on probation use",
        [
          unavailable("Smartphone", true),
          unavailable("Tablet", true),
          unavailable("Desktop or laptop", true),
          unavailable("Data missing", true),
        ],
        "Percentage of completed check ins",
      ),
    ],
  },
  {
    id: "time",
    visibleLabel: "Time",
    accessibleLabel: "Time",
    heading: "Time taken to complete tasks",
    position: 7,
    tables: [
      table(
        "How long tasks take for practitioners",
        [
          unavailable("Average time to register a person"),
          unavailable(
            "Average time between submission and review of a check in",
          ),
          unavailable("Average time to review a check in"),
        ],
        "",
        "Time",
      ),
      // The API already sends these figures, so they are checked like any other
      table(
        "How long it takes people to complete check ins",
        [
          duration("Time it takes 90% of check ins to be completed"),
          duration("Median time to complete check ins"),
          count("Number of check ins taking over 12 hours to complete"),
        ],
        "",
        "Time",
      ),
      table(
        "Which day check ins are completed",
        [
          unavailable("Number of check ins completed on day 1", true),
          unavailable("Number of check ins completed on day 2", true),
          unavailable("Number of check ins completed on day 3", true),
        ],
        "Percentage of completed check ins",
      ),
    ],
  },
  {
    id: "feedback",
    visibleLabel: "Feedback",
    accessibleLabel: "Feedback",
    heading: "Feedback form responses",
    position: 8,
    tables: [
      table("Number of responses to the feedback form", [
        count("Number of responses"),
      ]),
      table(
        "How easy was it for the person on probation to use online check ins",
        [
          count("Very easy", "percentage"),
          count("Easy", "percentage"),
          count("Neither easy or difficult", "percentage"),
          count("Difficult", "percentage"),
          count("Very difficult", "percentage"),
          count("Not answered"),
        ],
        "Percentage of responses",
        "Total",
        [
          "Very easy",
          "Easy",
          "Neither easy or difficult",
          "Difficult",
          "Very difficult",
        ],
      ),
      table(
        "Does the person on probation believe they are getting the support they need from probation",
        [
          count("Yes", "percentage"),
          count("No", "percentage"),
          count("Not answered"),
        ],
        "Percentage of responses",
        "Total",
        ["Yes", "No"],
      ),
      table(
        "Do online check ins help the person feel supported by probation",
        [
          count("Yes", "percentage"),
          count("No", "percentage"),
          count("Not answered"),
        ],
        "Percentage of responses",
        "Total",
        ["Yes", "No"],
      ),
      table(
        "Does using online check ins mean the person needs to get in touch with their probation officer less",
        [
          count("Yes", "percentage"),
          count("No", "percentage"),
          count("Not answered"),
        ],
        "Percentage of responses",
        "Total",
        ["Yes", "No"],
      ),
      table(
        "What parts of online check ins does the person think we could improve",
        [
          count("Finding out about online check ins", "percentage"),
          count("Being signed up to online check ins", "percentage"),
          count("Text or email notifications", "percentage"),
          count("Questions within the check in", "percentage"),
          count("Taking a video to check your identity", "percentage"),
          count("Getting help when something goes wrong", "percentage"),
          count(
            "What happened after you told probation you needed support",
            "percentage",
          ),
          count(
            "What happened after you asked for contact from probation",
            "percentage",
          ),
          count("Something else", "percentage"),
          count("Nothing needs to improve", "percentage"),
          count("Not answered"),
        ],
        "Percentage of responses",
        "Total",
        [
          "Finding out about online check ins",
          "Being signed up to online check ins",
          "Text or email notifications",
          "Questions within the check in",
          "Taking a video to check your identity",
          "Getting help when something goes wrong",
          "What happened after you told probation you needed support",
          "What happened after you asked for contact from probation",
          "Something else",
          "Nothing needs to improve",
        ],
      ),
    ],
  },
];
export type FeedbackResponsesRule =
  "everyResponse" | "atMostResponses" | "multipleChoice";
export const FEEDBACK_RESPONSES_RULES: Record<string, FeedbackResponsesRule> = {
  "How easy was it for the person on probation to use online check ins":
    "everyResponse",
  "Does the person on probation believe they are getting the support they need from probation":
    "everyResponse",
  "Do online check ins help the person feel supported by probation":
    "atMostResponses",
  "Does using online check ins mean the person needs to get in touch with their probation officer less":
    "atMostResponses",
  "What parts of online check ins does the person think we could improve":
    "multipleChoice",
};

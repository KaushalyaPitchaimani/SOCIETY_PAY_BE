import { prisma } from "../../prisma/client";

const MONTHLY_MAINTENANCE_PAISE = 120000;
const LATE_FEE_PAISE = 10000;
const YEARLY_PLAN_PAISE = 1440000;

const PAYMENT_TYPES = [
  "monthly",
  "multiMonth",
  "yearly",
  "arrearsClearance",
] as const;

type PaymentType = (typeof PAYMENT_TYPES)[number];

export interface PaymentPreviewQuery {
  type: PaymentType;
  month?: number;
  year?: number;
  months?: number;
  startMonth?: number;
  startYear?: number;
}

interface MonthPeriod {
  month: number;
  year: number;
}

interface MonthWithAmount extends MonthPeriod {
  label: string;
  amountPaise: number;
  latFeePaise: number;
  totalPaise: number;
  status?: "CURRENT" | "ARREAR";
}

interface ServiceError extends Error {
  statusCode: number;
}

/**
 * Creates an error that can be handled by the global error middleware.
 *
 * The service does not know about Express Response objects.
 * The controller/error middleware is responsible for sending the response.
 */
const createServiceError = (
  message: string,
  statusCode: number,
): ServiceError => {
  const error = new Error(message) as ServiceError;

  error.statusCode = statusCode;

  return error;
};

/**
 * Returns today's date in IST.
 *
 * Payment/late-fee calculations must use server-side IST,
 * never the browser/client timezone.
 */
const getISTToday = () => {
  const formatter = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });

  const parts = formatter.formatToParts(new Date());

  const getPart = (type: string) => {
    const part = parts.find((item) => item.type === type);

    if (!part) {
      throw new Error(`Unable to determine IST ${type}.`);
    }

    return Number(part.value);
  };

  return {
    day: getPart("day"),
    month: getPart("month"),
    year: getPart("year"),
  };
};

/**
 * Converts a DateTime into an IST month/year pair.
 */
const getISTMonthYear = (date: Date): MonthPeriod => {
  const formatter = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "numeric",
  });

  const parts = formatter.formatToParts(date);

  const getPart = (type: string) => {
    const part = parts.find((item) => item.type === type);

    if (!part) {
      throw new Error(`Unable to determine ${type}.`);
    }

    return Number(part.value);
  };

  return {
    month: getPart("month"),
    year: getPart("year"),
  };
};

/**
 * Converts a month/year pair into a numeric value.
 *
 * Example:
 * Jan 2025 -> 2025 * 12 + 1
 * Feb 2025 -> 2025 * 12 + 2
 *
 * Useful for comparing months without dealing with Date/timezones.
 */
const monthIndex = ({ month, year }: MonthPeriod) => {
  return year * 12 + month;
};

/**
 * Compares two month/year values.
 */
const isSameMonth = (first: MonthPeriod, second: MonthPeriod) => {
  return first.month === second.month && first.year === second.year;
};

/**
 * Returns true when first month comes before second month.
 */
const isBeforeMonth = (first: MonthPeriod, second: MonthPeriod) => {
  return monthIndex(first) < monthIndex(second);
};

/**
 * Adds N months to a month/year.
 */
const addMonths = (period: MonthPeriod, count: number): MonthPeriod => {
  const zeroBasedMonth = period.month - 1;

  const totalMonths = period.year * 12 + zeroBasedMonth + count;

  return {
    year: Math.floor(totalMonths / 12),
    month: (totalMonths % 12) + 1,
  };
};

/**
 * Returns all months between start and end, inclusive.
 */
const getMonthsInRange = (
  start: MonthPeriod,
  end: MonthPeriod,
): MonthPeriod[] => {
  if (isBeforeMonth(end, start)) {
    return [];
  }

  const months: MonthPeriod[] = [];

  let current = start;

  while (monthIndex(current) <= monthIndex(end)) {
    months.push(current);

    current = addMonths(current, 1);
  }

  return months;
};

/**
 * Returns a readable month label.
 *
 * Example:
 * { month: 8, year: 2025 }
 * -> "Aug 2025"
 */
const getMonthLabel = ({ month, year }: MonthPeriod) => {
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  return `${monthNames[month - 1]} ${year}`;
};

/**
 * Determines whether late fee applies to a particular month.
 *
 * Rules:
 * - Past months: late fee applies.
 * - Current month: late fee applies only after the 10th.
 * - Future months: late fee is always 0.
 */
const getLateFeeForMonth = (
  month: MonthPeriod,
  today: ReturnType<typeof getISTToday>,
) => {
  if (
    month.year < today.year ||
    (month.year === today.year && month.month < today.month)
  ) {
    return LATE_FEE_PAISE;
  }

  if (month.year === today.year && month.month === today.month) {
    return today.day > 10 ? LATE_FEE_PAISE : 0;
  }

  return 0;
};

/**
 * Returns the month immediately after a yearly plan ends.
 */
const getMonthAfterYearlyPlan = (plan: {
  endMonth: number;
  endYear: number;
}) => {
  return addMonths(
    {
      month: plan.endMonth,
      year: plan.endYear,
    },
    1,
  );
};

/**
 * Gets the latest yearly plan for the user.
 *
 * We use the latest created plan rather than relying only on
 * status = ACTIVE so that YEARLY_EXPIRED can be identified.
 */
const getLatestYearlyPlan = async (userId: string) => {
  return prisma.yearlyPlan.findFirst({
    where: {
      userId,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

/**
 * Gets all ledger months that have already been paid.
 */
const getPaidMonths = async (userId: string) => {
  const paidLedgerEntries = await prisma.monthlyLedger.findMany({
    where: {
      userId,
    },
    select: {
      month: true,
      year: true,
    },
  });

  return new Set(
    paidLedgerEntries.map((entry) => `${entry.year}-${entry.month}`),
  );
};

/**
 * Checks whether a month has already been paid.
 */
const isMonthPaid = (month: MonthPeriod, paidMonths: Set<string>) => {
  return paidMonths.has(`${month.year}-${month.month}`);
};

/**
 * Gets the starting month from which monthly dues should be calculated.
 *
 * Current PRD schema does not contain moveInDate, so createdAt
 * is being used as the current implementation's starting point.
 *
 * If moveInDate is added later, only this function needs to change.
 */
const getMonthlyDueStart = (
  userCreatedAt: Date,
  latestYearlyPlan: {
    endMonth: number;
    endYear: number;
  } | null,
): MonthPeriod => {
  const userStart = getISTMonthYear(userCreatedAt);

  if (!latestYearlyPlan) {
    return userStart;
  }

  const afterPlan = getMonthAfterYearlyPlan(latestYearlyPlan);

  /**
   * If the yearly plan ended after the user's
   * original start month, dues resume after the plan.
   */
  if (monthIndex(afterPlan) > monthIndex(userStart)) {
    return afterPlan;
  }

  return userStart;
};

/**
 * Gets all currently unpaid months.
 *
 * This only calculates months from the user's due start
 * through the current month.
 */
const getUnpaidMonths = async (
  userId: string,
  userCreatedAt: Date,
  latestYearlyPlan: {
    endMonth: number;
    endYear: number;
  } | null,
  paidMonths: Set<string>,
) => {
  const today = getISTToday();

  const currentMonth: MonthPeriod = {
    month: today.month,
    year: today.year,
  };

  const startMonth = getMonthlyDueStart(userCreatedAt, latestYearlyPlan);

  const dueMonths = getMonthsInRange(startMonth, currentMonth);

  return dueMonths.filter((month) => !isMonthPaid(month, paidMonths));
};

/**
 * Converts an unpaid month into its financial details.
 */
const buildMonthAmount = (
  month: MonthPeriod,
  today: ReturnType<typeof getISTToday>,
): MonthWithAmount => {
  const latFeePaise = getLateFeeForMonth(month, today);

  const isCurrent = month.month === today.month && month.year === today.year;

  return {
    month: month.month,
    year: month.year,
    label: getMonthLabel(month),
    amountPaise: MONTHLY_MAINTENANCE_PAISE,
    latFeePaise,
    totalPaise: MONTHLY_MAINTENANCE_PAISE + latFeePaise,
    status: isCurrent ? "CURRENT" : "ARREAR",
  };
};

/**
 * Returns true when a month is an arrear.
 */
const isArrear = (
  month: MonthPeriod,
  today: ReturnType<typeof getISTToday>,
) => {
  return (
    month.year < today.year ||
    (month.year === today.year && month.month < today.month)
  );
};

/**
 * Calculates the user's current financial status.
 *
 * Main endpoint:
 * GET /payments/outstanding
 */
export const getOutstandingBalanceForUser = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
  });

  if (!user) {
    throw createServiceError("User not found", 404);
  }

  const today = getISTToday();

  const currentMonth: MonthPeriod = {
    month: today.month,
    year: today.year,
  };

  const latestYearlyPlan = await getLatestYearlyPlan(userId);

  const paidMonths = await getPaidMonths(userId);

  /**
   * Check whether a yearly plan currently covers
   * the current month.
   */
  let yearlyPlanIsActive = false;

  if (latestYearlyPlan) {
    const planStart: MonthPeriod = {
      month: latestYearlyPlan.startMonth,
      year: latestYearlyPlan.startYear,
    };

    const planEnd: MonthPeriod = {
      month: latestYearlyPlan.endMonth,
      year: latestYearlyPlan.endYear,
    };

    yearlyPlanIsActive =
      monthIndex(currentMonth) >= monthIndex(planStart) &&
      monthIndex(currentMonth) <= monthIndex(planEnd);
  }

  /**
   * YEARLY_ACTIVE
   */
  if (yearlyPlanIsActive && latestYearlyPlan) {
    const planStart: MonthPeriod = {
      month: latestYearlyPlan.startMonth,
      year: latestYearlyPlan.startYear,
    };

    const monthsUsed = monthIndex(currentMonth) - monthIndex(planStart);

    const creditRemainingPaise = Math.max(
      0,
      latestYearlyPlan.totalPaise - monthsUsed * MONTHLY_MAINTENANCE_PAISE,
    );

    return {
      screenState: "YEARLY_ACTIVE",
      outstandingPaise: -creditRemainingPaise,
      outstandingDisplay: `-₹${(creditRemainingPaise / 100).toLocaleString(
        "en-IN",
      )}`,
      arrearsCount: 0,
      yearlyPlan: {
        start: getMonthLabel(planStart),
        end: getMonthLabel({
          month: latestYearlyPlan.endMonth,
          year: latestYearlyPlan.endYear,
        }),
        monthsUsed,
        creditRemainingPaise,
      },
    };
  }

  /**
   * No active yearly plan.
   *
   * Calculate normal monthly dues.
   */
  const unpaidMonths = await getUnpaidMonths(
    userId,
    user.createdAt,
    latestYearlyPlan,
    paidMonths,
  );

  const unpaidDetails = unpaidMonths.map((month) =>
    buildMonthAmount(month, today),
  );

  const arrears = unpaidDetails.filter((month) => month.status === "ARREAR");

  const currentMonthEntry = unpaidDetails.find(
    (month) => month.status === "CURRENT",
  );

  const arrearsTotalPaise = arrears.reduce(
    (sum, month) => sum + month.totalPaise,
    0,
  );

  const arrearsCount = arrears.length;

  const currentMonthIsPaid = !currentMonthEntry;

  let outstandingPaise = arrearsTotalPaise;

  if (currentMonthEntry) {
    outstandingPaise += currentMonthEntry.totalPaise;
  }

  let screenState:
    | "ALL_CLEAR"
    | "DUE_BEFORE_10"
    | "DUE_AFTER_10"
    | "ARREARS"
    | "YEARLY_EXPIRED";

  /**
   * If the latest yearly plan exists but its end month
   * has passed, expose YEARLY_EXPIRED.
   */
  const yearlyPlanExpired =
    latestYearlyPlan !== null &&
    monthIndex(currentMonth) >
      monthIndex({
        month: latestYearlyPlan.endMonth,
        year: latestYearlyPlan.endYear,
      });

  if (yearlyPlanExpired) {
    screenState = "YEARLY_EXPIRED";
  } else if (arrearsCount > 0) {
    screenState = "ARREARS";
  } else if (currentMonthIsPaid) {
    screenState = "ALL_CLEAR";
  } else {
    screenState = today.day > 10 ? "DUE_AFTER_10" : "DUE_BEFORE_10";
  }

  return {
    screenState,

    outstandingPaise,

    outstandingDisplay:
      outstandingPaise > 0
        ? `+₹${(outstandingPaise / 100).toLocaleString("en-IN")}`
        : `₹${(outstandingPaise / 100).toLocaleString("en-IN")}`,

    arrearsCount,

    arrearsTotalPaise,

    currentMonth: {
      month: today.month,
      year: today.year,
      isPaid: currentMonthIsPaid,
      lateFeeApplies: !currentMonthIsPaid && today.day > 10,
    },

    yearlyPlan:
      yearlyPlanExpired && latestYearlyPlan
        ? {
            start: getMonthLabel({
              month: latestYearlyPlan.startMonth,
              year: latestYearlyPlan.startYear,
            }),
            end: getMonthLabel({
              month: latestYearlyPlan.endMonth,
              year: latestYearlyPlan.endYear,
            }),
          }
        : null,
  };
};

/**
 * GET /payments/outstanding/breakdown
 *
 * Returns all unpaid past/current months.
 */
export const getOutstandingBreakdownForUser = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
  });

  if (!user) {
    throw createServiceError("User not found", 404);
  }

  const today = getISTToday();

  const latestYearlyPlan = await getLatestYearlyPlan(userId);

  const paidMonths = await getPaidMonths(userId);

  const unpaidMonths = await getUnpaidMonths(
    userId,
    user.createdAt,
    latestYearlyPlan,
    paidMonths,
  );

  const unpaidMonthsBreakdown = unpaidMonths.map((month) =>
    buildMonthAmount(month, today),
  );

  const arrears = unpaidMonthsBreakdown.filter(
    (month) => month.status === "ARREAR",
  );

  const arrearsTotalPaise = arrears.reduce(
    (sum, month) => sum + month.totalPaise,
    0,
  );

  const grandTotalPaise = unpaidMonthsBreakdown.reduce(
    (sum, month) => sum + month.totalPaise,
    0,
  );

  return {
    unpaidMonths: unpaidMonthsBreakdown,

    arrearsTotalPaise,

    grandTotalPaise,
  };
};

/**
 * Validates that the requested months are contiguous.
 */
const validateContiguousMonths = (months: MonthPeriod[]) => {
  for (let index = 1; index < months.length; index++) {
    const previous = months[index - 1];

    const current = months[index];

    const expected = addMonths(previous, 1);

    if (!isSameMonth(current, expected)) {
      throw createServiceError("Payment months must be contiguous.", 400);
    }
  }
};

/**
 * Gets the first unpaid month starting from
 * the current month and moving forward.
 */
const getNextUnpaidMonth = (today: MonthPeriod, paidMonths: Set<string>) => {
  let current = today;

  /**
   * Safety limit prevents an accidental infinite loop.
   */
  for (let index = 0; index < 120; index++) {
    if (!isMonthPaid(current, paidMonths)) {
      return current;
    }

    current = addMonths(current, 1);
  }

  throw createServiceError("Unable to determine the next unpaid month.", 500);
};

/**
 * Checks whether a requested month is already paid.
 */
const ensureMonthIsUnpaid = (month: MonthPeriod, paidMonths: Set<string>) => {
  if (isMonthPaid(month, paidMonths)) {
    throw createServiceError(
      `${getMonthLabel(month)} has already been paid.`,
      409,
    );
  }
};

/**
 * Checks whether a yearly plan is already active.
 */
const ensureNoActiveYearlyPlan = async (userId: string) => {
  const activePlan = await prisma.yearlyPlan.findFirst({
    where: {
      userId,
      status: "ACTIVE",
    },
  });

  if (activePlan) {
    throw createServiceError("An active yearly plan already exists.", 409);
  }
};

/**
 * Builds the financial information for selected months.
 */
const buildSelectedMonths = (
  months: MonthPeriod[],
  today: ReturnType<typeof getISTToday>,
) => {
  return months.map((month) => {
    const latFeePaise = getLateFeeForMonth(month, today);

    return {
      month: month.month,
      year: month.year,
      label: getMonthLabel(month),
      amountPaise: MONTHLY_MAINTENANCE_PAISE,
      latFeePaise,
      totalPaise: MONTHLY_MAINTENANCE_PAISE + latFeePaise,
    };
  });
};

/**
 * GET /payments/preview
 *
 * Calculates the exact amount for:
 *
 * monthly
 * multiMonth
 * yearly
 * arrearsClearance
 *
 * Amount is always calculated on the server.
 */
export const getPaymentPreviewForUser = async (
  userId: string,
  query: PaymentPreviewQuery,
) => {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
  });

  if (!user) {
    throw createServiceError("User not found", 404);
  }

  const today = getISTToday();

  const currentMonth: MonthPeriod = {
    month: today.month,
    year: today.year,
  };

  const paidMonths = await getPaidMonths(userId);

  const latestYearlyPlan = await getLatestYearlyPlan(userId);

  /**
   * First calculate arrears.
   *
   * Non-arrears payments are blocked when arrears exist.
   */
  const unpaidMonths = await getUnpaidMonths(
    userId,
    user.createdAt,
    latestYearlyPlan,
    paidMonths,
  );

  const arrears = unpaidMonths.filter((month) => isArrear(month, today));

  /**
   * ARREARS CLEARANCE
   *
   * Clears ALL past unpaid months.
   */
  if (query.type === "arrearsClearance") {
    if (arrears.length === 0) {
      throw createServiceError("No arrears to clear.", 400);
    }

    const months = buildSelectedMonths(arrears, today);

    const grandTotalPaise = months.reduce(
      (sum, month) => sum + month.totalPaise,
      0,
    );

    return {
      type: query.type,
      months,
      grandTotalPaise,
      grandTotalDisplay: `₹${(grandTotalPaise / 100).toLocaleString("en-IN")}`,
    };
  }

  /**
   * All other payment types require
   * arrears to be cleared first.
   */
  if (arrears.length > 0) {
    throw createServiceError(
      "Clear arrears first before making this payment.",
      402,
    );
  }

  /**
   * YEARLY
   *
   * ₹14,400 for 12 months.
   * No late fee.
   */
  if (query.type === "yearly") {
    await ensureNoActiveYearlyPlan(userId);

    if (query.startMonth === undefined || query.startYear === undefined) {
      throw createServiceError(
        "startMonth and startYear are required for yearly payment.",
        400,
      );
    }

    const startMonth: MonthPeriod = {
      month: query.startMonth,
      year: query.startYear,
    };

    const nextUnpaidMonth = getNextUnpaidMonth(currentMonth, paidMonths);

    if (!isSameMonth(startMonth, nextUnpaidMonth)) {
      throw createServiceError(
        `Yearly payment must start from ${getMonthLabel(nextUnpaidMonth)}.`,
        400,
      );
    }

    const months = getMonthsInRange(startMonth, addMonths(startMonth, 11));

    for (const month of months) {
      ensureMonthIsUnpaid(month, paidMonths);
    }

    /**
     * Yearly plan has no late fee.
     */
    const yearlyMonths = months.map((month) => ({
      month: month.month,
      year: month.year,
      label: getMonthLabel(month),
      amountPaise: MONTHLY_MAINTENANCE_PAISE,
      latFeePaise: 0,
      totalPaise: MONTHLY_MAINTENANCE_PAISE,
    }));

    return {
      type: query.type,
      months: yearlyMonths,
      grandTotalPaise: YEARLY_PLAN_PAISE,
      grandTotalDisplay: `₹${(YEARLY_PLAN_PAISE / 100).toLocaleString(
        "en-IN",
      )}`,
    };
  }

  /**
   * MONTHLY
   */
  if (query.type === "monthly") {
    if (query.month === undefined || query.year === undefined) {
      throw createServiceError(
        "month and year are required for monthly payment.",
        400,
      );
    }

    const selectedMonth: MonthPeriod = {
      month: query.month,
      year: query.year,
    };

    /**
     * Do not allow payment for a month
     * before the current month through this
     * payment type. Past dues belong to
     * arrearsClearance.
     */
    if (isBeforeMonth(selectedMonth, currentMonth)) {
      throw createServiceError(
        "Past unpaid months must be cleared using arrearsClearance.",
        400,
      );
    }

    ensureMonthIsUnpaid(selectedMonth, paidMonths);

    const months = buildSelectedMonths([selectedMonth], today);

    const grandTotalPaise = months[0].totalPaise;

    return {
      type: query.type,
      months,
      grandTotalPaise,
      grandTotalDisplay: `₹${(grandTotalPaise / 100).toLocaleString("en-IN")}`,
    };
  }

  /**
   * MULTI-MONTH
   *
   * Rules:
   * - Any N months.
   * - Must start from next unpaid month.
   * - Months must be contiguous.
   * - Already-paid months are rejected.
   * - Future months have zero late fee.
   */
  if (query.type === "multiMonth") {
    if (
      query.months === undefined ||
      query.startMonth === undefined ||
      query.startYear === undefined
    ) {
      throw createServiceError(
        "months, startMonth and startYear are required for multiMonth payment.",
        400,
      );
    }

    const startMonth: MonthPeriod = {
      month: query.startMonth,
      year: query.startYear,
    };

    const nextUnpaidMonth = getNextUnpaidMonth(currentMonth, paidMonths);

    /**
     * Multi-month must start from
     * the next unpaid month.
     */
    if (!isSameMonth(startMonth, nextUnpaidMonth)) {
      throw createServiceError(
        `Multi-month payment must start from ${getMonthLabel(nextUnpaidMonth)}.`,
        400,
      );
    }

    const selectedMonths = getMonthsInRange(
      startMonth,
      addMonths(startMonth, query.months - 1),
    );

    /**
     * Explicit contiguous validation.
     */
    validateContiguousMonths(selectedMonths);

    /**
     * No selected month can already
     * have a ledger entry.
     */
    for (const month of selectedMonths) {
      ensureMonthIsUnpaid(month, paidMonths);
    }

    const months = buildSelectedMonths(selectedMonths, today);

    const grandTotalPaise = months.reduce(
      (sum, month) => sum + month.totalPaise,
      0,
    );

    return {
      type: query.type,
      months,
      grandTotalPaise,
      grandTotalDisplay: `₹${(grandTotalPaise / 100).toLocaleString("en-IN")}`,
    };
  }

  /**
   * This should never happen because Zod
   * validates the payment type.
   */
  throw createServiceError("Invalid payment type.", 400);
};

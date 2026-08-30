import { prisma } from '../../prisma/client';
import { AppError } from '../../utils/AppError';

const MONTHLY_MAINTENANCE_PAISE = 120000;
const LATE_FEE_PAISE = 10000;

/**
 * Helper to get all months from a start date to an end date.
 */
const getMonthsInRange = (startDate: Date, endDate: Date) => {
    const startYear = startDate.getUTCFullYear();
    const startMonth = startDate.getUTCMonth();
    const endYear = endDate.getUTCFullYear();
    const endMonth = endDate.getUTCMonth();

    const months = [];
    for (let year = startYear; year <= endYear; year++) {
        const mStart = (year === startYear) ? startMonth : 0;
        const mEnd = (year === endYear) ? endMonth : 11;
        for (let month = mStart; month <= mEnd; month++) {
            months.push({ month: month + 1, year });
        }
    }
    return months;
};

/**
 * Calculates the user's current financial status.
 * This is the primary driver for the main payment screen.
 * @param userId - The ID of the user.
 * @returns The outstanding balance payload.
 */
export const getOutstandingBalanceForUser = async (userId: string) => {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User not found', 404);

    const now = new Date();
    const today = {
        day: now.getUTCDate(),
        month: now.getUTCMonth() + 1,
        year: now.getUTCFullYear(),
    };

    // 1. Check for an active yearly plan
    const activeYearlyPlan = await prisma.yearlyPlan.findFirst({
        where: { userId, status: 'ACTIVE' },
    });

    if (activeYearlyPlan) {
        const planStartDate = new Date(Date.UTC(activeYearlyPlan.startYear, activeYearlyPlan.startMonth - 1, 1));
        const planEndDate = new Date(Date.UTC(activeYearlyPlan.endYear, activeYearlyPlan.endMonth, 0));

        if (now <= planEndDate) {
            const monthsUsed = (today.year - planStartDate.getUTCFullYear()) * 12 + (today.month - planStartDate.getUTCMonth());
            const creditRemainingPaise = activeYearlyPlan.totalPaise - (monthsUsed * MONTHLY_MAINTENANCE_PAISE);

            return {
                screenState: 'YEARLY_ACTIVE',
                outstandingPaise: -creditRemainingPaise,
                outstandingDisplay: `-₹${(creditRemainingPaise / 100).toLocaleString('en-IN')}`,
                arrearsCount: 0,
                yearlyPlan: {
                    start: `${new Date(planStartDate).toLocaleString('default', { month: 'short' })} ${planStartDate.getUTCFullYear()}`,
                    end: `${new Date(planEndDate).toLocaleString('default', { month: 'short' })} ${planEndDate.getUTCFullYear()}`,
                    monthsUsed,
                    creditRemainingPaise,
                },
            };
        }
    }

    // 2. No active yearly plan, calculate monthly dues
    const allDueMonths = getMonthsInRange(user.createdAt, now);
    const paidLedgerEntries = await prisma.monthlyLedger.findMany({
        where: { userId },
        select: { month: true, year: true },
    });
    const paidMonthsSet = new Set(paidLedgerEntries.map(e => `${e.year}-${e.month}`));

    const unpaidMonths = allDueMonths.filter(m => !paidMonthsSet.has(`${m.year}-${m.month}`));

    let arrearsTotalPaise = 0;
    let arrearsCount = 0;
    let currentMonthIsPaid = true;
    let screenState: string;

    const currentMonthEntry = unpaidMonths.find(m => m.month === today.month && m.year === today.year);

    unpaidMonths.forEach(m => {
        const isArrear = m.year < today.year || (m.year === today.year && m.month < today.month);
        if (isArrear) {
            arrearsCount++;
            arrearsTotalPaise += MONTHLY_MAINTENANCE_PAISE + LATE_FEE_PAISE;
        }
    });

    let outstandingPaise = arrearsTotalPaise;
    if (currentMonthEntry) {
        currentMonthIsPaid = false;
        const lateFeeApplies = today.day > 10;
        outstandingPaise += MONTHLY_MAINTENANCE_PAISE + (lateFeeApplies ? LATE_FEE_PAISE : 0);
    }

    // Determine screenState
    if (arrearsCount > 0) {
        screenState = 'ARREARS';
    } else if (currentMonthIsPaid) {
        screenState = 'ALL_CLEAR';
    } else {
        screenState = today.day > 10 ? 'DUE_AFTER_10' : 'DUE_BEFORE_10';
    }
    
    // Handle YEARLY_EXPIRED state
    if (activeYearlyPlan && now > new Date(Date.UTC(activeYearlyPlan.endYear, activeYearlyPlan.endMonth, 0))) {
        screenState = 'YEARLY_EXPIRED';
    }

    return {
        screenState,
        outstandingPaise,
        outstandingDisplay: outstandingPaise > 0 ? `+₹${(outstandingPaise / 100).toLocaleString('en-IN')}` : `₹${(outstandingPaise / 100).toLocaleString('en-IN')}`,
        arrearsCount,
        arrearsTotalPaise,
        currentMonth: {
            month: today.month,
            year: today.year,
            isPaid: currentMonthIsPaid,
            lateFeeApplies: !currentMonthIsPaid && today.day > 10,
        },
        yearlyPlan: null,
    };
};

/**
 * Generates a month-by-month breakdown of all unpaid dues.
 * @param userId - The ID of the user.
 * @returns A detailed breakdown of unpaid months.
 */
export const getOutstandingBreakdownForUser = async (userId: string) => {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User not found', 404);

    const now = new Date();
    const allDueMonths = getMonthsInRange(user.createdAt, now);
    const paidLedgerEntries = await prisma.monthlyLedger.findMany({
        where: { userId },
        select: { month: true, year: true },
    });
    const paidMonthsSet = new Set(paidLedgerEntries.map(e => `${e.year}-${e.month}`));

    const unpaidMonthsBreakdown = allDueMonths
        .filter(m => !paidMonthsSet.has(`${m.year}-${m.month}`))
        .map(m => {
            const isCurrentMonth = m.month === now.getUTCMonth() + 1 && m.year === now.getUTCFullYear();
            const lateFeeApplies = isCurrentMonth ? now.getUTCDate() > 10 : true;
            const latFeePaise = lateFeeApplies ? LATE_FEE_PAISE : 0;
            return {
                month: m.month,
                year: m.year,
                label: `${new Date(Date.UTC(m.year, m.month - 1)).toLocaleString('default', { month: 'short' })} ${m.year}`,
                amountPaise: MONTHLY_MAINTENANCE_PAISE,
                latFeePaise,
                totalPaise: MONTHLY_MAINTENANCE_PAISE + latFeePaise,
                status: isCurrentMonth ? 'CURRENT' : 'ARREAR',
            };
        });

    const arrearsTotalPaise = unpaidMonthsBreakdown
        .filter(m => m.status === 'ARREAR')
        .reduce((sum, m) => sum + m.totalPaise, 0);

    const grandTotalPaise = unpaidMonthsBreakdown.reduce((sum, m) => sum + m.totalPaise, 0);

    return {
        unpaidMonths: unpaidMonthsBreakdown,
        arrearsTotalPaise,
        grandTotalPaise,
    };
};

interface PaymentPreviewQuery {
    type: 'monthly' | 'multiMonth' | 'yearly' | 'arrearsClearance';
    month?: number;
    year?: number;
    months?: number;
    startMonth?: number;
    startYear?: number;
}

/**
 * Previews the cost of a potential payment based on query parameters.
 * @param userId - The ID of the user.
 * @param query - The payment preview options.
 * @returns A preview of the payment details and total cost.
 */
export const getPaymentPreviewForUser = async (userId: string, query: PaymentPreviewQuery) => {
    // This function is complex and depends on the output of the above functions.
    // For now, it will return a placeholder and check for arrears as per the PRD.
    const { arrearsCount } = await getOutstandingBalanceForUser(userId);

    if (arrearsCount > 0 && query.type !== 'arrearsClearance') {
        throw new AppError('Clear arrears first before making this payment.', 402);
    }

    // TODO: Implement the full preview logic for each payment type.
    const placeholderPayload = {
        type: query.type,
        months: [],
        grandTotalPaise: 0,
        grandTotalDisplay: '₹0',
    };

    return placeholderPayload;
};

import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import * as paymentService from '../../../outstanding-payment.service';
import { IUser } from '../../interfaces/user.interface';

/**
 * @route GET /api/v1/payments/outstanding
 * @description Get the user's current financial status and screen state.
 * @access Private
 */
export const getOutstandingBalance = asyncHandler(async (req: Request, res: Response) => {
    const user = req.user as IUser;
    const outstandingData = await paymentService.getOutstandingBalanceForUser(user.id);

    res.status(200).json({
        statusCode: 200,
        message: 'Outstanding balance retrieved.',
        payload: outstandingData,
    });
});

/**
 * @route GET /api/v1/payments/outstanding/breakdown
 * @description Get a month-by-month breakdown of all unpaid dues.
 * @access Private
 */
export const getOutstandingBreakdown = asyncHandler(async (req: Request, res: Response) => {
    const user = req.user as IUser;
    const breakdownData = await paymentService.getOutstandingBreakdownForUser(user.id);

    res.status(200).json({
        statusCode: 200,
        message: 'Breakdown retrieved.',
        payload: breakdownData,
    });
});

/**
 * @route GET /api/v1/payments/preview
 * @description Preview the cost of a potential payment.
 * @access Private
 */
export const getPaymentPreview = asyncHandler(async (req: Request, res: Response) => {
    const user = req.user as IUser;
    const preview = await paymentService.getPaymentPreviewForUser(user.id, req.query as any);

    res.status(200).json({
        statusCode: 200,
        message: 'Payment preview calculated.',
        payload: preview,
    });
});

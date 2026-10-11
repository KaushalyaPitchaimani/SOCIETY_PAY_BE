
import { Request, Response } from "express";
import * as paymentService from "./outstanding-payment.service";
import { sendSuccess } from "../../utils/response";
import type { PaymentPreviewQuery } from "./outstanding-payment.service";

export const getOutstandingBalance = async (
  req: Request,
  res: Response,
) => {
  const userId = req.user!.id;

  const outstandingData =
    await paymentService.getOutstandingBalanceForUser(userId);

  return sendSuccess(
    res,
    200,
    "Outstanding balance retrieved.",
    outstandingData,
  );
};

export const getOutstandingBreakdown = async (
  req: Request,
  res: Response,
) => {
  const userId = req.user!.id;

  const breakdownData =
    await paymentService.getOutstandingBreakdownForUser(userId);

  return sendSuccess(
    res,
    200,
    "Breakdown retrieved.",
    breakdownData,
  );
};

export const getPaymentPreview = async (
  req: Request,
  res: Response,
) => {
  const userId = req.user!.id;

  const query =
    req.query as unknown as PaymentPreviewQuery;

  const preview =
    await paymentService.getPaymentPreviewForUser(
      userId,
      query,
    );

  return sendSuccess(
    res,
    200,
    "Payment preview calculated.",
    preview,
  );
};

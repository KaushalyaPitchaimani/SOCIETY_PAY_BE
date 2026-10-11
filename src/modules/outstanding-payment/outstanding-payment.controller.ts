import { Request, Response } from "express";
import * as paymentService from "./outstanding-payment.service";
import type { PaymentPreviewQuery } from "./outstanding-payment.service";

export const getOutstandingBalance = async (
  req: Request,
  res: Response,
) => {
  const userId = req.user!.id;

  const outstandingData =
    await paymentService.getOutstandingBalanceForUser(userId);

  return res.status(200).json({
    statusCode: 200,
    message: "Outstanding balance retrieved.",
    payload: outstandingData,
  });
};

export const getOutstandingBreakdown = async (
  req: Request,
  res: Response,
) => {
  const userId = req.user!.id;

  const breakdownData =
    await paymentService.getOutstandingBreakdownForUser(userId);

  return res.status(200).json({
    statusCode: 200,
    message: "Breakdown retrieved.",
    payload: breakdownData,
  });
};

export const getPaymentPreview = async (
  req: Request,
  res: Response,
) => {
  const userId = req.user!.id;

  const preview =
    await paymentService.getPaymentPreviewForUser(
      userId,
      req.query as unknown as PaymentPreviewQuery,
    );

  return res.status(200).json({
    statusCode: 200,
    message: "Payment preview calculated.",
    payload: preview,
  });
};
import { Response } from "express";

export const sendSuccess = <T>(
  res: Response,
  statusCode: number,
  message: string,
  payload: T | null = null,
) => {
  return res.status(statusCode).json({
    statusCode,
    message,
    payload,
  });
};

export const sendError = (
  res: Response,
  statusCode: number,
  message: string,
  errors?: Array<{
    field: string;
    message: string;
  }>,
) => {
  return res.status(statusCode).json({
    statusCode,
    message,
    ...(errors && { errors }),
  });
};
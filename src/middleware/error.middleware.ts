import { Request, Response, NextFunction } from "express";
import { Prisma } from "../generated/prisma";
import { ZodError } from "zod";
import { sendError } from "../utils/response";

interface AppError extends Error {
  statusCode?: number;
}

export const errorMiddleware = (
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  // If the response has already started, delegate to Express.
  if (res.headersSent) {
    return next(error);
  }

  // Handle Zod validation errors.
  if (error instanceof ZodError) {
    const errors = error.issues.map((issue) => ({
      field: issue.path.map(String).join(".") || "unknown",
      message: issue.message,
    }));

    return sendError(res, 400, "Validation failed", errors);
  }

  // Handle duplicate database records.
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return sendError(res, 409, "A record with this value already exists.");
  }

  const err = error as AppError;

  // Log technical details on the server only.
  console.error("Request error:", error);

  const statusCode =
    typeof err?.statusCode === "number" &&
    err.statusCode >= 400 &&
    err.statusCode <= 599
      ? err.statusCode
      : 500;

  const message =
    statusCode === 500
      ? "Internal server error."
      : err.message || "Request failed.";

  return sendError(res, statusCode, message);
};

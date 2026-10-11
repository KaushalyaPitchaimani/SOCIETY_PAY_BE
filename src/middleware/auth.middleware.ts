import { Request, Response, NextFunction } from "express";
import { prisma } from "../prisma/client";
import { verifyToken } from "../utils/jwt";
import { sendError } from "../utils/response";

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const token = req.cookies?.jwt;

    if (!token) {
      return sendError(res, 401, "Authentication required.");
    }

    const payload = verifyToken(token);

    const blacklistedToken = await prisma.tokenBlacklist.findUnique({
      where: {
        token,
      },
    });

    if (blacklistedToken) {
      return sendError(res, 401, "Authentication required.");
    }

    req.user = {
      id: payload.userId,
      role: payload.role,
    };

    next();
  } catch {
    return sendError(res, 401, "Invalid or expired token.");
  }
};

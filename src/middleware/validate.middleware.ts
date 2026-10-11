import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { sendError } from "../utils/response";

type ValidatedRequest = {
  body?: Request["body"];
  params?: Request["params"];
  query?: Request["query"];
};

export const validate =
  (schema: z.ZodTypeAny) =>
  (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse({
      body: req.body,
      params: req.params,
      query: req.query,
    });

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path[issue.path.length - 1]?.toString() ?? "unknown",
        message: issue.message,
      }));

      return sendError(res, 400, "Validation failed", errors);
    }

    const data = result.data as ValidatedRequest;

    if (data.body !== undefined) {
      req.body = data.body;
    }

    if (data.params !== undefined) {
      req.params = data.params;
    }

    if (data.query !== undefined) {
      req.query = data.query;
    }

    next();
  };

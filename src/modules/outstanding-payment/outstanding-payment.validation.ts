import { z } from "zod";

const paymentTypeEnum = z.enum(
  ["monthly", "multiMonth", "yearly", "arrearsClearance"],
  {
    error: "Invalid payment 'type' specified.",
  },
);

export const paymentPreviewSchema = z.object({
  query: z
    .object({
      type: paymentTypeEnum,

      month: z.coerce.number().int().min(1).max(12).optional(),

      year: z.coerce.number().int().min(2020).max(2050).optional(),

      months: z.coerce.number().int().min(1).optional(),

      startMonth: z.coerce.number().int().min(1).max(12).optional(),

      startYear: z.coerce.number().int().min(2020).max(2050).optional(),
    })
    .refine(
      (data) => {
        if (data.type === "monthly") {
          return data.month !== undefined && data.year !== undefined;
        }

        if (data.type === "multiMonth") {
          return (
            data.months !== undefined &&
            data.startMonth !== undefined &&
            data.startYear !== undefined
          );
        }

        if (data.type === "yearly") {
          return data.startMonth !== undefined && data.startYear !== undefined;
        }

        if (data.type === "arrearsClearance") {
          return true;
        }

        return false;
      },
      {
        message:
          "Invalid query parameter combination for the selected payment type.",
        path: ["type"],
      },
    ),
});

export type PaymentPreviewQuery = z.infer<typeof paymentPreviewSchema>["query"];

import { z } from "zod";

export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Name must contain at least 2 characters"),
    roomNumber: z.string().trim().min(1, "Room number is required"),
    email: z
      .string()
      .trim()
      .email("Invalid email address")
      .transform((email) => email.toLowerCase()),

    mobile: z
      .string()
      .regex(/^[6-9]\d{9}$/, "Must be a valid 10-digit Indian mobile number"),

    password: z
      .string()
      .min(8, "Password must contain at least 8 characters")
      .regex(/[A-Z]/, "Password must contain an uppercase letter")
      .regex(/[a-z]/, "Password must contain a lowercase letter")
      .regex(/\d/, "Password must contain a number")
      .regex(/[^A-Za-z0-9]/, "Password must contain a special character"),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z
      .string()
      .trim()
      .email("Invalid email address")
      .transform((email) => email.toLowerCase()),

    password: z.string().min(1, "Password is required"),
  }),
});

export const verifyEmailSchema = z.object({
  params: z.object({
    token: z.string().length(64, "Invalid verification token"),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z
      .string()
      .trim()
      .email("Invalid email address")
      .transform((email) => email.toLowerCase()),
  }),
});

export const resetPasswordSchema = z.object({
  params: z.object({
    token: z.string().length(64, "Invalid reset token"),
  }),

  body: z
    .object({
      password: z
        .string()
        .min(8, "Password must contain at least 8 characters")
        .regex(/[A-Z]/, "Password must contain an uppercase letter")
        .regex(/[a-z]/, "Password must contain a lowercase letter")
        .regex(/\d/, "Password must contain a number")
        .regex(/[^A-Za-z0-9]/, "Password must contain a special character"),

      confirmPassword: z.string(),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: "Passwords do not match",
      path: ["confirmPassword"],
    }),
});

export type RegisterInput = z.infer<typeof registerSchema>["body"];

export type LoginInput = z.infer<typeof loginSchema>["body"];

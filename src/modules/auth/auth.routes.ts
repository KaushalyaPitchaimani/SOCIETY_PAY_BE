import { Router } from "express";

import {
  register,
  verify,
  login,
  logout,
  forgotPassword,
  resetPassword,
} from "./auth.controller";

import {
  registerSchema,
  verifyEmailSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "./auth.validation";

import { validate } from "../../middleware/validate.middleware";

const router = Router();

router.post("/register", validate(registerSchema), register);
router.get("/verify/:token", validate(verifyEmailSchema), verify);
router.post("/login", validate(loginSchema), login);
router.post("/logout", logout);
router.post("/forgot-password", validate(forgotPasswordSchema), forgotPassword);
router.post(
  "/reset-password/:token",
  validate(resetPasswordSchema),
  resetPassword,
);

export default router;

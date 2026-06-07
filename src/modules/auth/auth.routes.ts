import { Router } from "express";
import * as controller from "./auth.controller";

const router = Router();

router.post("/register", controller.register);
router.get("/verify/:token", controller.verify);
router.post("/login", controller.login);
router.post("/logout", controller.logout);
router.post("/forgot-password", controller.forgotPassword);
router.post("/reset-password/:token", controller.resetPassword);

export default router;
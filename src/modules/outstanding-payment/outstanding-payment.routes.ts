import { Router } from "express";
import * as paymentsController from "./outstanding-payment.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { paymentPreviewSchema } from "./outstanding-payment.validation";

const router = Router();

router.use(authenticate);

router.get("/outstanding", paymentsController.getOutstandingBalance);

router.get(
  "/outstanding/breakdown",
  paymentsController.getOutstandingBreakdown,
);

router.get(
  "/preview",
  validate(paymentPreviewSchema),
  paymentsController.getPaymentPreview,
);

export default router;
